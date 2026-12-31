# Provedores da casa (gateway, SearXNG, sem voz na nuvem) com transporte httpx falso — nada sai pra rede.
import json

import httpx
import pytest

from app.core.config import settings
from app.providers.interfaces import LLMMessage
from app.providers.llm.gateway import GatewayLLM
from app.providers.search.searxng import SearxngSearch
from app.providers.voice.sem_voz import SemVoz


def _http(handler) -> httpx.AsyncClient:
    return httpx.AsyncClient(transport=httpx.MockTransport(handler))


@pytest.fixture
def gateway(monkeypatch):
    monkeypatch.setattr(settings, "GATEWAY_URL", "http://litellm:4000/v1")
    monkeypatch.setattr(settings, "GATEWAY_KEY", "chave-falsa")


async def test_generate_pede_ao_gateway_sem_temperatura_no_claude(gateway):
    pedidos: list[httpx.Request] = []

    def handler(req: httpx.Request) -> httpx.Response:
        pedidos.append(req)
        return httpx.Response(200, json={"choices": [{"message": {"content": "oi, tudo bem?"}}]})

    llm = GatewayLLM(_http(handler))
    texto = await llm.generate([LLMMessage("system", "sys"), LLMMessage("user", "oi")])
    assert texto == "oi, tudo bem?"

    req = pedidos[0]
    assert str(req.url) == "http://litellm:4000/v1/chat/completions"  # /v1 da base não duplica
    assert req.headers["authorization"] == "Bearer chave-falsa"
    corpo = json.loads(req.content)
    assert corpo["model"] == "claude-haiku"
    assert [m["role"] for m in corpo["messages"]] == ["system", "user"]
    assert "temperature" not in corpo


async def test_generate_modelo_local_recebe_temperatura(gateway):
    corpos: list[dict] = []

    def handler(req: httpx.Request) -> httpx.Response:
        corpos.append(json.loads(req.content))
        return httpx.Response(200, json={"choices": [{"message": {"content": [{"type": "text", "text": "ok"}]}}]})

    llm = GatewayLLM(_http(handler))
    assert await llm.generate([LLMMessage("user", "oi")], model="zaeon-local-lfm2", temperature=0.2) == "ok"
    assert corpos[0]["model"] == "zaeon-local-lfm2" and corpos[0]["temperature"] == 0.2


async def test_sem_endereco_ou_chave_falha_claro(monkeypatch):
    monkeypatch.setattr(settings, "GATEWAY_URL", None)
    monkeypatch.setattr(settings, "GATEWAY_KEY", None)
    with pytest.raises(RuntimeError, match="GATEWAY_URL"):
        await GatewayLLM().generate([LLMMessage("user", "oi")])


async def test_erro_do_gateway_sobe(gateway):
    llm = GatewayLLM(_http(lambda req: httpx.Response(401, json={"error": "chave recusada"})))
    with pytest.raises(httpx.HTTPStatusError):
        await llm.generate([LLMMessage("user", "oi")])


async def test_embed_usa_o_modelo_da_casa_e_confere_a_dimensao(gateway):
    corpos: list[dict] = []

    def handler(req: httpx.Request) -> httpx.Response:
        corpos.append(json.loads(req.content))
        assert str(req.url) == "http://litellm:4000/v1/embeddings"
        return httpx.Response(200, json={"data": [
            {"index": 1, "embedding": [0.2] * 1024}, {"index": 0, "embedding": [0.1] * 1024},
        ]})

    llm = GatewayLLM(_http(handler))
    vetores = await llm.embed(["a", "b"])
    assert corpos[0] == {"model": "zaeon-local-embed", "input": ["a", "b"]}
    assert [v[0] for v in vetores] == [0.1, 0.2] and len(vetores[0]) == 1024  # na ordem do pedido
    with pytest.raises(RuntimeError, match="dimensões"):
        await llm.embed(["a"], dim=1536)


async def test_busca_no_searxng(monkeypatch):
    monkeypatch.setattr(settings, "SEARXNG_URL", "http://searxng:8080")
    pedidos: list[httpx.Request] = []

    def handler(req: httpx.Request) -> httpx.Response:
        pedidos.append(req)
        return httpx.Response(200, json={"results": [
            {"title": "A", "url": "https://a.example", "content": "trecho a"},
            {"title": "sem url"},
            {"title": "B", "url": "https://b.example", "content": "trecho b"},
        ]})

    busca = SearxngSearch(_http(handler))
    web = await busca.web_search("fotossíntese", k=5)
    assert [(h.title, h.url, h.source) for h in web] == [
        ("A", "https://a.example", "web"), ("B", "https://b.example", "web"),
    ]
    assert pedidos[0].url.params["format"] == "json" and pedidos[0].url.params["categories"] == "general"
    academica = await busca.academic_search("fotossíntese", k=1)
    assert len(academica) == 1 and academica[0].source == "academic"
    assert pedidos[1].url.params["categories"] == "science"


async def test_busca_sem_searxng_ou_com_erro_devolve_vazio(monkeypatch):
    monkeypatch.setattr(settings, "SEARXNG_URL", None)
    assert await SearxngSearch().web_search("x") == []
    monkeypatch.setattr(settings, "SEARXNG_URL", "http://searxng:8080")
    assert await SearxngSearch(_http(lambda req: httpx.Response(502))).web_search("x") == []


async def test_sem_voz_na_nuvem():
    voz = SemVoz()
    assert await voz.stt(b"audio") == "" and await voz.tts("oi") == b""
