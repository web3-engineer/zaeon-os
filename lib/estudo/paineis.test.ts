import { describe, expect, it } from "vitest";
import { LIMIAR_MINI, MEIO_MIN, PADRAO, larguraDesejada, larguras, lerPaineis, soltarArraste } from "./paineis";

const ambos = { arvore: true, conversa: true };

describe("larguraDesejada", () => {
  it("mini e normal fixos; o ajuste fino vale no normal", () => {
    expect(larguraDesejada("arvore", { tamanho: "mini" }, 1400)).toBe(56);
    expect(larguraDesejada("conversa", { tamanho: "mini" }, 1400)).toBe(48);
    expect(larguraDesejada("arvore", { tamanho: "normal" }, 1400)).toBe(300);
    expect(larguraDesejada("conversa", { tamanho: "normal", px: 410 }, 1400)).toBe(410);
  });
  it("expandido: árvore = max(45%, 420); conversa = max(50%, 480)", () => {
    expect(larguraDesejada("arvore", { tamanho: "expandido" }, 1400)).toBe(630);
    expect(larguraDesejada("arvore", { tamanho: "expandido" }, 800)).toBe(420);
    expect(larguraDesejada("conversa", { tamanho: "expandido" }, 1400)).toBe(700);
    expect(larguraDesejada("conversa", { tamanho: "expandido" }, 800)).toBe(480);
  });
});

describe("larguras", () => {
  it("cabendo, cada um fica com o que quer", () => {
    expect(larguras(PADRAO, 1400, ambos)).toEqual({ arvore: 300, conversa: 360 });
  });
  it(`o meio nunca fica com menos de ${MEIO_MIN}: o maior encolhe primeiro`, () => {
    const w = larguras({ arvore: { tamanho: "normal" }, conversa: { tamanho: "expandido" } }, 1000, ambos);
    expect(1000 - w.arvore - w.conversa).toBe(MEIO_MIN);
    expect(w.arvore).toBe(300);
    expect(w.conversa).toBe(380);
  });
  it("mini não encolhe; painel fora da tela vale 0", () => {
    expect(larguras({ arvore: { tamanho: "mini" }, conversa: { tamanho: "expandido" } }, 900, ambos)).toEqual({ arvore: 56, conversa: 480 });
    expect(larguras(PADRAO, 1400, { arvore: true, conversa: false })).toEqual({ arvore: 300, conversa: 0 });
  });
  it("tela apertada: encolhem até o limiar e o meio fica com os seus 320", () => {
    const w = larguras({ arvore: { tamanho: "expandido" }, conversa: { tamanho: "expandido" } }, 700, ambos);
    expect(w.arvore).toBeGreaterThanOrEqual(LIMIAR_MINI);
    expect(w.conversa).toBeGreaterThanOrEqual(LIMIAR_MINI);
    expect(700 - w.arvore - w.conversa).toBe(MEIO_MIN);
  });
  it("mais apertada que dois limiares + o meio: encolhem até a largura de mini, sem tirar o meio", () => {
    const w = larguras({ arvore: { tamanho: "expandido" }, conversa: { tamanho: "expandido" } }, 520, ambos);
    expect(520 - w.arvore - w.conversa).toBe(MEIO_MIN);
    expect(w.arvore).toBeGreaterThanOrEqual(56);
    expect(w.conversa).toBeGreaterThanOrEqual(48);
  });
});

describe("soltarArraste", () => {
  it(`abaixo de ${LIMIAR_MINI} px vira mini`, () => {
    expect(soltarArraste("arvore", 120, 1400, 360)).toEqual({ tamanho: "mini" });
  });
  it("senão, normal com o ajuste fino, sem invadir o meio", () => {
    expect(soltarArraste("arvore", 380, 1400, 360)).toEqual({ tamanho: "normal", px: 380 });
    expect(soltarArraste("arvore", 900, 1400, 360)).toEqual({ tamanho: "normal", px: 1400 - 360 - MEIO_MIN });
  });
});

describe("lerPaineis", () => {
  it("lixo vira o padrão; o ajuste fino só vale no normal", () => {
    expect(lerPaineis(null)).toEqual(PADRAO);
    expect(lerPaineis("{")).toEqual(PADRAO);
    expect(lerPaineis(JSON.stringify({ arvore: { tamanho: "gigante" }, conversa: { tamanho: "mini", px: 400 } }))).toEqual({ arvore: PADRAO.arvore, conversa: { tamanho: "mini" } });
    expect(lerPaineis(JSON.stringify({ arvore: { tamanho: "normal", px: 333.4 } })).arvore).toEqual({ tamanho: "normal", px: 333 });
  });
});
