"""
Camada de LLM. Ponto ÚNICO onde o serviço fala com um modelo: o GATEWAY da casa (LiteLLM, API
compatível com a da OpenAI), que só serve os nossos modelos locais e o Claude. Sem SDK de provedor:
httpx puro. Os testes trocam o cliente por um falso com `definir_cliente(...)` e nada sai pra rede.
(Até dez/2026 esta camada chamava o Gemini pelo SDK google-genai; saiu junto com o Google.)

Garantias desta camada:
  • saída estruturada: o JSON Schema do Pydantic vai no `system`, a resposta é validada pelo próprio
    modelo Pydantic, e resposta fora do schema vira retentativa (o gateway não tem `response_schema`
    que valha para o Claude e para os locais ao mesmo tempo);
  • timeout por chamada E prazo total (deadline absoluto em loop.time()) — nunca passa do prazo;
  • retentativa com backoff exponencial + jitter em 429 / 5xx / timeout / saída inválida,
    no máximo 2 retentativas e só se ainda couber no prazo;
  • erros tipados que a API mapeia pra HTTP: PrazoEsgotado→504, ProvedorIndisponivel→503,
    SaidaInvalida→502.

Ambiente (os mesmos nomes do app):
  GATEWAY_URL   endereço do gateway (ex.: http://litellm:4000), com ou sem /v1 no fim.
  chave         a primeira preenchida de GATEWAY_KEY_RESEARCH_ENGINE, GATEWAY_KEY_ORQUESTRA,
                GATEWAY_KEY_DEFAULT, GATEWAY_MASTER_KEY.
  RESEARCH_ENGINE_MODEL   grupo do gateway (padrão: claude-sonnet).
"""
from __future__ import annotations

import asyncio
import json
import logging
import random
from dataclasses import dataclass, field
from typing import Any, TypeVar

import httpx
from pydantic import BaseModel, ValidationError

import config

log = logging.getLogger("research-engine.llm")

T = TypeVar("T", bound=BaseModel)

# Folga reservada no fim do prazo pra serializar a resposta e devolver — a chamada ao provedor
# nunca usa o prazo inteiro.
_FOLGA_S = 0.05


# ── Erros tipados ────────────────────────────────────────────────────────────
class ErroLLM(Exception):
    """Base dos erros desta camada. `chamadas` = quantas vezes o provedor foi chamado."""

    def __init__(self, mensagem: str, chamadas: int = 0):
        super().__init__(mensagem)
        self.chamadas = chamadas


class PrazoEsgotado(ErroLLM):
    """Estourou o prazo (por chamada ou total) → 504."""


class ProvedorIndisponivel(ErroLLM):
    """Sem credencial, modelo inexistente, 429/5xx persistente → 503."""


class SaidaInvalida(ErroLLM):
    """O modelo respondeu, mas o JSON não valida (ou veio truncado) após as retentativas → 502."""


# ── Uso ──────────────────────────────────────────────────────────────────────
@dataclass
class Uso:
    prompt_tokens: int = 0
    completion_tokens: int = 0
    chamadas: int = 0
    modelos: list[str] = field(default_factory=list)

    def somar(self, outro: "Uso") -> None:
        self.prompt_tokens += outro.prompt_tokens
        self.completion_tokens += outro.completion_tokens
        self.chamadas += outro.chamadas
        for m in outro.modelos:
            if m not in self.modelos:
                self.modelos.append(m)


# ── Cliente ──────────────────────────────────────────────────────────────────
class ErroHttp(Exception):
    """O gateway respondeu com erro. `.code` = status HTTP (é por ele que a retentativa decide)."""

    def __init__(self, code: int, corpo: str = ""):
        super().__init__(f"HTTP {code}: {corpo[:200]}")
        self.code = code


@dataclass
class Resposta:
    """O que interessa de uma resposta do gateway."""

    texto: str
    prompt_tokens: int = 0
    completion_tokens: int = 0
    truncada: bool = False  # finish_reason == "length": o teto de tokens cortou a saída


def _eh_claude(modelo: str) -> bool:
    return "claude" in modelo.lower()


def _texto_do_conteudo(conteudo: Any) -> str:
    """`message.content` vem como texto; alguns caminhos devolvem lista de partes."""
    if isinstance(conteudo, str):
        return conteudo
    if isinstance(conteudo, list):
        return "".join(
            p.get("text", "") for p in conteudo if isinstance(p, dict) and p.get("type", "text") == "text"
        )
    return ""


class ClienteGateway:
    """Fala com o gateway por httpx (`POST {base}/v1/chat/completions`). Um por processo."""

    def __init__(self, base: str, chave: str, http: httpx.AsyncClient | None = None):
        base = base.rstrip("/")
        self.url = f"{base[:-3] if base.endswith('/v1') else base}/v1/chat/completions"
        self._chave = chave
        self._http = http or httpx.AsyncClient()

    async def completar(
        self,
        *,
        modelo: str,
        sistema: str,
        mensagem: str,
        temperatura: float,
        max_tokens: int,
        timeout_s: float,
    ) -> Resposta:
        corpo: dict[str, Any] = {
            "model": modelo,
            "messages": [{"role": "system", "content": sistema}, {"role": "user", "content": mensagem}],
            "max_tokens": max_tokens,
        }
        # O Claude recusa temperatura fora do padrão; só os modelos locais a recebem.
        if not _eh_claude(modelo):
            corpo["temperature"] = temperatura
        esforco = config.thinking_level()
        if esforco:
            corpo["reasoning_effort"] = esforco
        r = await self._http.post(
            self.url,
            json=corpo,
            headers={"Authorization": f"Bearer {self._chave}"},
            timeout=max(0.001, timeout_s),
        )
        if r.status_code >= 400:
            raise ErroHttp(r.status_code, r.text)
        dados = r.json()
        escolha = (dados.get("choices") or [{}])[0]
        uso = dados.get("usage") or {}
        return Resposta(
            texto=_texto_do_conteudo((escolha.get("message") or {}).get("content")),
            prompt_tokens=int(uso.get("prompt_tokens") or 0),
            completion_tokens=int(uso.get("completion_tokens") or 0),
            truncada=escolha.get("finish_reason") == "length",
        )


_cliente: Any = None


def definir_cliente(cliente: Any) -> None:
    """Injeta um cliente (testes) ou zera (None) pra recriar a partir do env."""
    global _cliente
    _cliente = cliente


def _base() -> str:
    return config.env("GATEWAY_URL")


_CHAVES = ("GATEWAY_KEY_RESEARCH_ENGINE", "GATEWAY_KEY_ORQUESTRA", "GATEWAY_KEY_DEFAULT", "GATEWAY_MASTER_KEY")


def _chave() -> str:
    for nome in _CHAVES:
        valor = config.env(nome)
        if valor:
            return valor
    return ""


def configurado() -> bool:
    """Há endereço e chave do gateway pra tentar chamar? (não faz rede)."""
    if _cliente is not None:
        return True
    return bool(_base() and _chave())


def backend() -> str:
    return "gateway"


def _criar_cliente() -> Any:
    base, chave = _base(), _chave()
    if not base:
        raise ProvedorIndisponivel("sem GATEWAY_URL: o serviço só fala com o gateway da casa")
    if not chave:
        raise ProvedorIndisponivel(f"sem chave do gateway: defina uma de {', '.join(_CHAVES)}")
    return ClienteGateway(base, chave)


def obter_cliente() -> Any:
    global _cliente
    if _cliente is None:
        _cliente = _criar_cliente()
    return _cliente


# ── Chamada estruturada com retentativa ──────────────────────────────────────
# Indireção pra os testes não dormirem de verdade.
_dormir = asyncio.sleep


def _agora() -> float:
    return asyncio.get_running_loop().time()


def _status_http(exc: BaseException) -> int | None:
    """Código HTTP de um erro do gateway (ErroHttp tem .code)."""
    codigo = getattr(exc, "code", None)
    return codigo if isinstance(codigo, int) else None


def sistema_com_schema(sistema: str, schema: type[BaseModel]) -> str:
    """O `system` que vai ao modelo: as instruções + o formato exigido da resposta."""
    esquema = json.dumps(schema.model_json_schema(), ensure_ascii=False)
    return (
        f"{sistema}\n\n"
        "FORMATO DA RESPOSTA: responda APENAS com um objeto JSON válido, sem cerca de código e sem "
        f"texto antes ou depois, seguindo este JSON Schema:\n{esquema}"
    )


def extrair_json(texto: str) -> str:
    """Tira cerca de código e texto em volta do objeto JSON (o modelo às vezes embrulha a resposta)."""
    t = (texto or "").strip()
    if t.startswith("```"):
        t = t.split("\n", 1)[1] if "\n" in t else ""
        t = t.rsplit("```", 1)[0].strip()
    if not t.startswith("{"):
        ini, fim = t.find("{"), t.rfind("}")
        if ini != -1 and fim > ini:
            t = t[ini : fim + 1]
    return t


async def gerar_estruturado(
    *,
    schema: type[T],
    sistema: str,
    mensagem: str,
    deadline: float,
    temperatura: float = 0.7,
) -> tuple[T, Uso]:
    """
    Chama o modelo (pelo gateway) com saída estruturada e devolve (objeto validado, uso).

    `deadline` é ABSOLUTO no relógio do loop (`asyncio.get_running_loop().time() + segundos`).
    Levanta PrazoEsgotado / ProvedorIndisponivel / SaidaInvalida.
    """
    cliente = obter_cliente()
    nome_modelo = config.modelo()
    tentativas = 1 + config.max_retentativas()
    uso = Uso(modelos=[nome_modelo])
    sistema_final = sistema_com_schema(sistema, schema)
    ultimo: ErroLLM | None = None

    for n in range(tentativas):
        restante = deadline - _agora() - _FOLGA_S
        if restante <= 0:
            raise PrazoEsgotado("prazo esgotado antes da chamada ao provedor", uso.chamadas)
        timeout_s = min(config.timeout_requisicao_s(), restante)

        uso.chamadas += 1
        try:
            resp = await asyncio.wait_for(
                cliente.completar(
                    modelo=nome_modelo,
                    sistema=sistema_final,
                    mensagem=mensagem,
                    temperatura=temperatura,
                    max_tokens=config.max_output_tokens(),
                    timeout_s=timeout_s,
                ),
                timeout=timeout_s,
            )
        except (asyncio.TimeoutError, TimeoutError):
            ultimo = PrazoEsgotado(f"provedor não respondeu em {timeout_s:.2f}s", uso.chamadas)
        except asyncio.CancelledError:
            raise
        except Exception as exc:  # erros do gateway (ErroHttp) e de transporte (httpx)
            status = _status_http(exc)
            if status == 429 or (status is not None and status >= 500):
                ultimo = ProvedorIndisponivel(f"provedor respondeu {status}", uso.chamadas)
            elif status is not None:
                # 400/401/403/404 (ex.: modelo aposentado) não melhoram com retentativa.
                raise ProvedorIndisponivel(
                    f"provedor recusou ({status}): {str(exc)[:200]}", uso.chamadas
                ) from exc
            elif "timeout" in type(exc).__name__.lower():
                ultimo = PrazoEsgotado(f"timeout de transporte: {exc}", uso.chamadas)
            else:
                # falha de rede (conexão recusada, DNS…) → trata como indisponível e retenta
                ultimo = ProvedorIndisponivel(f"falha de transporte: {exc!r}"[:240], uso.chamadas)
        else:
            uso.prompt_tokens += resp.prompt_tokens
            uso.completion_tokens += resp.completion_tokens
            if resp.truncada:
                ultimo = SaidaInvalida("saída truncada (teto de tokens)", uso.chamadas)
            else:
                texto = extrair_json(resp.texto)
                try:
                    return schema.model_validate_json(texto), uso
                except ValidationError as exc:
                    ultimo = SaidaInvalida(
                        f"JSON fora do schema: {exc.errors()[:2]} — bruto: {texto[:200]!r}",
                        uso.chamadas,
                    )

        # Vai retentar? Só se sobrar tentativa E o backoff + uma chamada mínima couberem no prazo.
        if n + 1 >= tentativas:
            break
        espera = config.backoff_base_s() * (2**n) + random.uniform(0, config.backoff_base_s())
        if _agora() + espera + _FOLGA_S >= deadline:
            break
        log.warning("tentativa %d falhou (%s); nova em %.2fs", n + 1, ultimo, espera)
        await _dormir(espera)

    assert ultimo is not None
    ultimo.chamadas = uso.chamadas
    raise ultimo
