import { describe, expect, it } from "vitest";
import { MAX_PEDIDO, posicaoValida, turnosDaConversa, valeRever, type MsgParaRever } from "./reverConversa";

const c: MsgParaRever[] = [
  { id: "a0", role: "assistant", text: "Oi! No que posso ajudar?" },
  { id: "u1", role: "user", text: "O que é   entropia?" },
  { id: "a1", role: "assistant", text: "É uma medida de desordem.", passos: [{ rotulo: "Lendo a pergunta" }, { rotulo: "Buscando fontes" }, { rotulo: "Buscando fontes" }] },
  { id: "a1b", role: "assistant", text: "Quer um exemplo?" },
  { id: "u2", role: "user", text: "   " },
  { id: "u3", role: "user", text: "Sim, com gelo." },
];

describe("rever a conversa turno a turno", () => {
  it("um turno por pedido, com a resposta e os passos; saudação sem pedido e pedido sem resposta também contam", () => {
    const t = turnosDaConversa(c);
    expect(t.map((x) => x.n)).toEqual([1, 2, 3]);
    expect(t[0]).toMatchObject({ pedido: "", resposta: "Oi! No que posso ajudar?", idDoPedido: null, idDaResposta: "a0" });
    expect(t[1]).toMatchObject({ pedido: "O que é entropia?", resposta: "É uma medida de desordem. Quer um exemplo?", passos: ["Lendo a pergunta", "Buscando fontes"], idDoPedido: "u1", idDaResposta: "a1b" });
    expect(t[2]).toMatchObject({ pedido: "Sim, com gelo.", resposta: "", idDaResposta: null });
  });
  it("corta o que é longo e não inventa turno de mensagem vazia", () => {
    const t = turnosDaConversa([{ id: "u", role: "user", text: "x".repeat(900) }, { id: "a", role: "assistant", text: "" }]);
    expect(t).toHaveLength(1); expect(t[0].pedido.length).toBe(MAX_PEDIDO); expect(t[0].pedido.endsWith("…")).toBe(true);
    expect(turnosDaConversa([{ id: "a", role: "assistant", text: " " }])).toEqual([]);
  });
  it("a posição fica presa ao que existe e só vale rever com dois turnos ou mais", () => {
    expect(posicaoValida(1, 3)).toBe(1); expect(posicaoValida(9, 3)).toBe(2); expect(posicaoValida(-1, 3)).toBe(2); expect(posicaoValida(0.5, 3)).toBe(2); expect(posicaoValida(0, 0)).toBe(0);
    expect(valeRever(turnosDaConversa(c))).toBe(true); expect(valeRever(turnosDaConversa(c.slice(0, 1)))).toBe(false);
  });
});
