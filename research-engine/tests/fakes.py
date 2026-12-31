"""Cliente do gateway FALSO: nada sai pra rede. Cada chamada consome o próximo 'roteiro'."""
from __future__ import annotations

import asyncio
import json
from typing import Any

import llm


def resp(dados: Any, *, finish: str = "stop", prompt: int = 100, saida: int = 50) -> llm.Resposta:
    """Resposta como o ClienteGateway devolve. `finish="length"` = cortada pelo teto de tokens."""
    texto = dados if isinstance(dados, str) else json.dumps(dados, ensure_ascii=False)
    return llm.Resposta(texto=texto, prompt_tokens=prompt, completion_tokens=saida, truncada=finish == "length")


def erro(codigo: int) -> llm.ErroHttp:
    return llm.ErroHttp(codigo, '{"error": {"message": "falso"}}')


class Demora:
    """Roteiro: dorme `s` segundos (de verdade) antes de responder `depois`."""

    def __init__(self, s: float, depois: Any = None):
        self.s, self.depois = s, depois


class ClienteFalso:
    """`roteiro`: lista de respostas/exceções/Demora; o último item se repete indefinidamente."""

    def __init__(self, *roteiro: Any):
        self.roteiro = list(roteiro)
        self.chamadas: list[dict[str, Any]] = []

    async def completar(self, **pedido: Any) -> Any:
        self.chamadas.append(pedido)
        if not self.roteiro:
            raise AssertionError("ClienteFalso: chamada além do roteiro")
        passo = self.roteiro.pop(0) if len(self.roteiro) > 1 else self.roteiro[0]
        if isinstance(passo, Demora):
            await asyncio.sleep(passo.s)
            passo = passo.depois
        if isinstance(passo, BaseException):
            raise passo
        return passo


SAIDA_OK = {
    "type": "Pioneira",
    "title": "Bioacústica e pigmentação em Phalaenopsis amabilis",
    "rationale": "Nenhum estudo cruzou bioacústica com pigmentação em Orchidaceae ornamentais.",
    "novelty_angle": "Primeira interface entre neurociência vegetal e genômica de pigmentação.",
    "gap_score": 0.87,
    "citadas": [],
    "inline_citation": None,
}
