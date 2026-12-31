# research-engine/tests/test_llm.py — camada de LLM: saída estruturada, retentativa, prazo.
import asyncio
import time

import pytest

import llm
from models import SaidaModelo
from tests.fakes import SAIDA_OK, Demora, erro, resp


def _deadline(s: float) -> float:
    return asyncio.get_running_loop().time() + s


async def _gerar(prazo_s: float = 10.0):
    return await llm.gerar_estruturado(
        schema=SaidaModelo, sistema="sys", mensagem="msg", deadline=_deadline(prazo_s)
    )


async def test_saida_estruturada(cliente):
    c = cliente(resp(SAIDA_OK, prompt=120, saida=80))
    saida, uso = await _gerar()
    assert isinstance(saida, SaidaModelo)
    assert saida.type == "Pioneira" and saida.gap_score == 0.87
    assert (uso.prompt_tokens, uso.completion_tokens, uso.chamadas) == (120, 80, 1)
    assert uso.modelos == ["claude-sonnet"]

    pedido = c.chamadas[0]
    assert pedido["modelo"] == "claude-sonnet"
    assert pedido["mensagem"] == "msg"
    assert pedido["max_tokens"] >= 4096  # os 1800 de antes truncavam o JSON
    assert pedido["timeout_s"] > 0
    # o `system` leva as instruções E o formato exigido (o JSON Schema do Pydantic)
    assert pedido["sistema"].startswith("sys")
    assert "JSON Schema" in pedido["sistema"] and '"gap_score"' in pedido["sistema"]


async def test_modelo_vem_do_env(cliente, monkeypatch):
    monkeypatch.setenv("RESEARCH_ENGINE_MODEL", "zaeon-local-lfm2")
    c = cliente(resp(SAIDA_OK))
    _, uso = await _gerar()
    assert c.chamadas[0]["modelo"] == "zaeon-local-lfm2"
    assert uso.modelos == ["zaeon-local-lfm2"]


async def test_retenta_429_e_depois_sucesso(cliente, esperas):
    c = cliente(erro(429), resp(SAIDA_OK))
    saida, uso = await _gerar()
    assert saida.title.startswith("Bioacústica")
    assert uso.chamadas == 2 and len(c.chamadas) == 2
    assert len(esperas) == 1 and esperas[0] > 0  # backoff aconteceu


async def test_backoff_exponencial_com_jitter(cliente, esperas, monkeypatch):
    monkeypatch.setenv("RESEARCH_ENGINE_BACKOFF_BASE_MS", "100")
    cliente(erro(503), erro(503), resp(SAIDA_OK))
    await _gerar()
    assert len(esperas) == 2
    assert 0.1 <= esperas[0] <= 0.2   # base·2⁰ + jitter[0, base]
    assert 0.2 <= esperas[1] <= 0.3   # base·2¹ + jitter


async def test_5xx_persistente_no_maximo_2_retentativas(cliente):
    c = cliente(erro(500))
    with pytest.raises(llm.ProvedorIndisponivel) as e:
        await _gerar()
    assert len(c.chamadas) == 3 and e.value.chamadas == 3


async def test_4xx_nao_retenta(cliente):
    c = cliente(erro(404))  # ex.: modelo aposentado
    with pytest.raises(llm.ProvedorIndisponivel):
        await _gerar()
    assert len(c.chamadas) == 1


async def test_json_invalido_retenta_e_recupera(cliente):
    c = cliente(resp("isto não é json {{{"), resp(SAIDA_OK))
    saida, _ = await _gerar()
    assert saida.gap_score == 0.87 and len(c.chamadas) == 2


async def test_resposta_embrulhada_em_cerca_ou_texto_e_aceita(cliente):
    import json

    cercada = "```json\n" + json.dumps(SAIDA_OK, ensure_ascii=False) + "\n```"
    com_texto = "Segue a sugestão:\n" + json.dumps(SAIDA_OK, ensure_ascii=False) + "\nEspero ter ajudado."
    for bruto in (cercada, com_texto):
        c = cliente(resp(bruto))
        saida, _ = await _gerar()
        assert saida.gap_score == 0.87 and len(c.chamadas) == 1


async def test_truncado_no_teto_de_tokens_retenta(cliente):
    c = cliente(resp('{"title": "corta', finish="length"), resp(SAIDA_OK))
    await _gerar()
    assert len(c.chamadas) == 2


async def test_saida_invalida_apos_retentativas(cliente):
    cliente(resp({"sem": "campos"}))
    with pytest.raises(llm.SaidaInvalida):
        await _gerar()


async def test_prazo_estoura_rapido(cliente):
    cliente(Demora(5, resp(SAIDA_OK)))
    t0 = time.monotonic()
    with pytest.raises(llm.PrazoEsgotado):
        await _gerar(prazo_s=0.3)
    assert time.monotonic() - t0 < 0.45  # nunca segura além do prazo


async def test_nao_dorme_backoff_que_passaria_do_prazo(cliente, esperas, monkeypatch):
    monkeypatch.setenv("RESEARCH_ENGINE_BACKOFF_BASE_MS", "5000")
    c = cliente(erro(429))
    with pytest.raises(llm.ProvedorIndisponivel):
        await _gerar(prazo_s=1.0)
    assert esperas == [] and len(c.chamadas) == 1


async def test_sem_credencial_indisponivel():
    assert llm.configurado() is False
    with pytest.raises(llm.ProvedorIndisponivel):
        await _gerar()


def test_so_o_gateway_e_precisa_de_endereco_e_chave(monkeypatch):
    assert llm.backend() == "gateway" and not llm.configurado()
    monkeypatch.setenv("GATEWAY_URL", "http://litellm:4000")
    assert not llm.configurado()  # endereço sem chave
    monkeypatch.setenv("GATEWAY_MASTER_KEY", "mestra")
    assert llm.configurado() and llm._chave() == "mestra"
    # a chave própria do serviço vence a geral
    monkeypatch.setenv("GATEWAY_KEY_DEFAULT", "geral")
    assert llm._chave() == "geral"
    monkeypatch.setenv("GATEWAY_KEY_RESEARCH_ENGINE", "minha")
    assert llm._chave() == "minha"


def test_credencial_de_provedor_de_fora_nao_conta(monkeypatch):
    for nome in ("GEMINI_API_KEY", "GOOGLE_API_KEY", "GOOGLE_CREDENTIALS", "HF_TOKEN", "OPENAI_API_KEY"):
        monkeypatch.setenv(nome, "k")
    monkeypatch.setenv("GOOGLE_GENAI_USE_VERTEXAI", "true")
    assert not llm.configurado()
