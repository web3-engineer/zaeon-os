# research-engine/tests/test_gateway_http.py — o ClienteGateway DE VERDADE, transporte httpx falso (sem rede).
# Pega quebra no formato do pedido/resposta do gateway (API compatível com a da OpenAI).
import asyncio
import json

import httpx

import llm
from models import SaidaModelo
from tests.fakes import SAIDA_OK


def _cliente(handler) -> llm.ClienteGateway:
    return llm.ClienteGateway(
        "http://litellm:4000", "chave-falsa", http=httpx.AsyncClient(transport=httpx.MockTransport(handler))
    )


def _corpo(dados: dict, status: int = 200, finish: str = "stop") -> httpx.Response:
    return httpx.Response(status, json={
        "choices": [{"message": {"role": "assistant", "content": json.dumps(dados)}, "finish_reason": finish}],
        "usage": {"prompt_tokens": 11, "completion_tokens": 7, "total_tokens": 18},
    })


async def _gerar():
    return await llm.gerar_estruturado(
        schema=SaidaModelo, sistema="sys", mensagem="msg",
        deadline=asyncio.get_running_loop().time() + 5,
    )


async def test_pedido_e_resposta_no_formato_do_gateway():
    pedidos: list[httpx.Request] = []

    def handler(req: httpx.Request) -> httpx.Response:
        pedidos.append(req)
        return _corpo(SAIDA_OK)

    llm.definir_cliente(_cliente(handler))
    saida, uso = await _gerar()
    assert saida.title == SAIDA_OK["title"]
    assert (uso.prompt_tokens, uso.completion_tokens, uso.chamadas) == (11, 7, 1)

    req = pedidos[0]
    assert str(req.url) == "http://litellm:4000/v1/chat/completions"
    assert req.headers["authorization"] == "Bearer chave-falsa"
    corpo = json.loads(req.content)
    assert corpo["model"] == "claude-sonnet"
    assert corpo["max_tokens"] == 8192
    assert [m["role"] for m in corpo["messages"]] == ["system", "user"]
    assert corpo["messages"][0]["content"].startswith("sys") and "JSON Schema" in corpo["messages"][0]["content"]
    assert corpo["messages"][1]["content"] == "msg"
    # o Claude recusa temperatura fora do padrão: não vai no pedido; nem formato de resposta de outro provedor
    assert "temperature" not in corpo and "response_format" not in corpo and "reasoning_effort" not in corpo


async def test_modelo_local_recebe_temperatura_e_o_esforco_vem_do_env(monkeypatch):
    pedidos: list[httpx.Request] = []

    def handler(req: httpx.Request) -> httpx.Response:
        pedidos.append(req)
        return _corpo(SAIDA_OK)

    monkeypatch.setenv("RESEARCH_ENGINE_MODEL", "zaeon-local-lfm2")
    monkeypatch.setenv("RESEARCH_ENGINE_THINKING_LEVEL", "low")
    llm.definir_cliente(_cliente(handler))
    await _gerar()
    corpo = json.loads(pedidos[0].content)
    assert corpo["model"] == "zaeon-local-lfm2" and corpo["temperature"] == 0.7
    assert corpo["reasoning_effort"] == "low"


async def test_base_com_v1_no_fim_nao_duplica():
    c = llm.ClienteGateway("http://litellm:4000/v1/", "k")
    assert c.url == "http://litellm:4000/v1/chat/completions"


async def test_429_vira_retentativa():
    respostas = [httpx.Response(429, json={"error": {"message": "limite"}}), _corpo(SAIDA_OK)]

    def handler(req: httpx.Request) -> httpx.Response:
        return respostas.pop(0)

    llm.definir_cliente(_cliente(handler))
    _, uso = await _gerar()
    assert uso.chamadas == 2


async def test_401_nao_retenta_e_vira_indisponivel():
    vezes = 0

    def handler(req: httpx.Request) -> httpx.Response:
        nonlocal vezes
        vezes += 1
        return httpx.Response(401, json={"error": {"message": "chave recusada"}})

    llm.definir_cliente(_cliente(handler))
    try:
        await _gerar()
        raise AssertionError("era pra falhar")
    except llm.ProvedorIndisponivel as e:
        assert "401" in str(e)
    assert vezes == 1


async def test_cortada_no_teto_de_tokens_retenta():
    respostas = [_corpo({"title": "corta"}, finish="length"), _corpo(SAIDA_OK)]

    def handler(req: httpx.Request) -> httpx.Response:
        return respostas.pop(0)

    llm.definir_cliente(_cliente(handler))
    _, uso = await _gerar()
    assert uso.chamadas == 2
