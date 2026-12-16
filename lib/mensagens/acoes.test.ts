/**
 * #978 PR 2 — as regras puras de responder, reagir, editar e apagar (lib/mensagens/acoes).
 */
import { describe, it, expect } from "vitest";
import {
  alternarReacao, escondidaNaLista, lerReacoes, podeApagarParaTodos, podeEditar, previaDaResposta, reacoesParaWire,
  reagirNaTela, trocarMensagem, PRAZO_APAGAR_TODOS_MS, PRAZO_EDITAR_MS, RESPOSTA_PREVIA_MAX, TEXTO_APAGADA,
} from "./acoes";

const EU = "a".repeat(24), GI = "b".repeat(24);
const AGORA = Date.parse("2026-12-15T12:00:00Z");
const msg = (o: Partial<{ autorTipo: string; autorId: string; createdAt: string; apagadaEm: string | null }> = {}) =>
  ({ autorTipo: "humano", autorId: EU, createdAt: new Date(AGORA - 60_000).toISOString(), apagadaEm: null, ...o });

describe("reações (item 8)", () => {
  it("lerReacoes: aceita só emojis da lista e ids sem repetir; lixo vira vazio", () => {
    expect(lerReacoes({ "👍": [EU, EU, GI, 3], "🐍": [EU], "❤️": [] })).toEqual({ "👍": [EU, GI] });
    expect(lerReacoes(null)).toEqual({});
    expect(lerReacoes([1, 2])).toEqual({});
  });
  it("uma por pessoa: a mesma de novo tira, outra troca", () => {
    const um = alternarReacao({}, "👍", EU);
    expect(um).toEqual({ "👍": [EU] });
    expect(alternarReacao(um, "👍", EU)).toEqual({});
    expect(alternarReacao({ "👍": [EU, GI] }, "❤️", EU)).toEqual({ "👍": [GI], "❤️": [EU] });
  });
  it("para a tela: na ordem da lista, só as que têm alguém", () => {
    expect(reacoesParaWire({ "❓": [GI], "👍": [EU] })).toEqual([{ emoji: "👍", quem: [EU] }, { emoji: "❓", quem: [GI] }]);
  });
  it("reagirNaTela: otimista; tirar a última reação deixa sem reações", () => {
    const m = { id: "1", texto: "oi", reacoes: [{ emoji: "👍", quem: [EU] }] };
    expect(reagirNaTela(m, "👍", EU).reacoes).toBeUndefined();
    expect(reagirNaTela(m, "😂", GI).reacoes).toEqual([{ emoji: "👍", quem: [EU] }, { emoji: "😂", quem: [GI] }]);
  });
});

describe("editar e apagar (item 9)", () => {
  it("editar: só a minha, de pessoa, não apagada, até 15 min", () => {
    expect(podeEditar(msg(), EU, AGORA)).toBe(true);
    expect(podeEditar(msg({ autorId: GI }), EU, AGORA)).toBe(false);
    expect(podeEditar(msg({ autorTipo: "agente" }), EU, AGORA)).toBe(false);
    expect(podeEditar(msg({ apagadaEm: new Date(AGORA).toISOString() }), EU, AGORA)).toBe(false);
    expect(podeEditar(msg({ createdAt: new Date(AGORA - PRAZO_EDITAR_MS - 1).toISOString() }), EU, AGORA)).toBe(false);
  });
  it("apagar para todos: só a minha, até 24 h", () => {
    expect(podeApagarParaTodos(msg({ createdAt: new Date(AGORA - PRAZO_EDITAR_MS * 2).toISOString() }), EU, AGORA)).toBe(true);
    expect(podeApagarParaTodos(msg({ createdAt: new Date(AGORA - PRAZO_APAGAR_TODOS_MS - 1).toISOString() }), EU, AGORA)).toBe(false);
    expect(podeApagarParaTodos(msg({ autorId: GI }), EU, AGORA)).toBe(false);
  });
  it("trocarMensagem: troca pelo id, guarda a foto de antes e marca o trecho de quem respondia à apagada", () => {
    type M = { id: string; texto: string; autorAvatar?: string | null; apagada?: boolean; respondeA?: { id: string; autorNome: string; texto: string; apagada?: boolean } };
    const lista: M[] = [
      { id: "1", texto: "oi", autorAvatar: "/f.png" },
      { id: "2", texto: "re", respondeA: { id: "1", autorNome: "Gi", texto: "oi" } },
    ];
    const nova = trocarMensagem(lista, { id: "1", texto: "", apagada: true, autorAvatar: null });
    expect(nova[0]).toMatchObject({ apagada: true, autorAvatar: "/f.png" });
    expect(nova[1].respondeA).toEqual({ id: "1", autorNome: "Gi", texto: TEXTO_APAGADA, apagada: true });
  });
});

describe("responder (item 7)", () => {
  it("o trecho é uma linha só e curta", () => {
    expect(previaDaResposta("  oi\n\ntudo   bem? ")).toBe("oi tudo bem?");
    expect(previaDaResposta("x".repeat(500))).toHaveLength(RESPOSTA_PREVIA_MAX);
  });
});

describe("arquivar e apagar conversa (item 10)", () => {
  const d = (iso: string) => new Date(iso);
  it("arquivada some da lista, mas volta com mensagem não lida", () => {
    expect(escondidaNaLista({ arquivada: true, naoLidas: 0 })).toBe(true);
    expect(escondidaNaLista({ arquivada: true, naoLidas: 2 })).toBe(false);
    expect(escondidaNaLista({ naoLidas: 0 })).toBe(false);
  });
  it("apagada para mim some até chegar mensagem depois do apagar", () => {
    const ate = d("2026-12-15T10:00:00Z");
    expect(escondidaNaLista({ naoLidas: 0, apagadaAte: ate, ultimaEm: d("2026-12-15T09:00:00Z") })).toBe(true);
    expect(escondidaNaLista({ naoLidas: 0, apagadaAte: ate, ultimaEm: null })).toBe(true);
    expect(escondidaNaLista({ naoLidas: 1, apagadaAte: ate, ultimaEm: d("2026-12-15T11:00:00Z") })).toBe(false);
  });
});
