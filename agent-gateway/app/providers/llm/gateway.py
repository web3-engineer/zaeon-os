"""LLMProvider concreto — o GATEWAY da casa (LiteLLM, API compatível com a da OpenAI).

O gateway só serve os nossos modelos locais e o Claude. Sem SDK de provedor: httpx puro.
(Até dez/2026 este provider era o Gemini no Vertex; saiu junto com o Google.)

PONTO DE PAUSA: precisa de GATEWAY_URL + GATEWAY_KEY no ambiente do worker.
"""
from __future__ import annotations

from typing import Any, AsyncIterator, Optional

import httpx

from app.core.config import settings
from app.providers.interfaces import LLMMessage, LLMProvider


class GatewayLLM(LLMProvider):
    def __init__(self, http: Optional[httpx.AsyncClient] = None) -> None:
        self._http = http

    # ── transporte ──
    def _base(self) -> str:
        base = (settings.GATEWAY_URL or "").rstrip("/")
        if not base or not settings.GATEWAY_KEY:
            raise RuntimeError("GatewayLLM: defina GATEWAY_URL e GATEWAY_KEY")
        return base[:-3] if base.endswith("/v1") else base

    async def _post(self, caminho: str, corpo: dict[str, Any]) -> dict[str, Any]:
        url = f"{self._base()}{caminho}"
        http = self._http or httpx.AsyncClient()
        try:
            r = await http.post(
                url, json=corpo,
                headers={"Authorization": f"Bearer {settings.GATEWAY_KEY}"},
                timeout=settings.GATEWAY_TIMEOUT_S,
            )
            r.raise_for_status()
            return r.json()
        finally:
            if self._http is None:
                await http.aclose()

    # ── geração ──
    async def generate(self, messages: list[LLMMessage], *, model: Optional[str] = None,
                       temperature: float = 0.7, tools: Optional[list[dict]] = None,
                       cache_key: Optional[str] = None) -> str:
        nome = model or settings.MODELO_PADRAO
        corpo: dict[str, Any] = {
            "model": nome,
            "messages": [{"role": m.role, "content": m.content} for m in messages],
            "max_tokens": settings.MAX_TOKENS_RESPOSTA,
        }
        # O Claude recusa temperatura fora do padrão; só os modelos locais a recebem.
        if "claude" not in nome.lower():
            corpo["temperature"] = temperature
        if tools:
            corpo["tools"] = tools
        dados = await self._post("/v1/chat/completions", corpo)
        conteudo = ((dados.get("choices") or [{}])[0].get("message") or {}).get("content")
        if isinstance(conteudo, list):  # alguns caminhos devolvem lista de partes
            conteudo = "".join(p.get("text", "") for p in conteudo if isinstance(p, dict))
        return conteudo or ""

    async def stream(self, messages: list[LLMMessage], *,
                     model: Optional[str] = None) -> AsyncIterator[str]:
        # O WhatsApp entrega a mensagem inteira: uma chamada só, um pedaço só.
        yield await self.generate(messages, model=model)

    # ── embeddings (o Qwen3 da casa: 1024 dimensões) ──
    async def embed(self, texts: list[str], *, dim: int = 1024) -> list[list[float]]:
        dados = await self._post(
            "/v1/embeddings", {"model": settings.EMBEDDING_MODEL, "input": texts}
        )
        itens = sorted(dados.get("data") or [], key=lambda d: d.get("index", 0))
        vetores = [list(d.get("embedding") or []) for d in itens]
        if any(len(v) != dim for v in vetores):
            raise RuntimeError(
                f"GatewayLLM.embed: o modelo devolveu {len(vetores[0]) if vetores else 0} "
                f"dimensões, esperava {dim}"
            )
        return vetores
