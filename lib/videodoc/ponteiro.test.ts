import { describe, expect, it } from "vitest";
import { inicioDoAlvo, opacidadeDoTopico, pontoDoPonteiro, MAX_TRECHO_DA_PERGUNTA, perguntaSobreOPonto } from "./ponteiro";
import type { Roteiro } from "./roteiro";

const f = (alvo: string) => ({ fala: "x", legenda: "x", alvo });
const r: Roteiro = { titulo: "T", slides: [{ titulo: "A", topicos: [{ id: "t1", texto: "um" }, { id: "t2", texto: "dois" }, { id: "t3", texto: "mudo" }], frases: [f("titulo"), f("t2"), f("t1"), f("t2")] }, { titulo: "B", topicos: [{ id: "t1", texto: "outro" }], frases: [f("t1")] }] };
describe("ponteiro e holofote do vídeo do documento", () => {
  it("diz quando um tópico começa a ser falado, no slide certo", () => {
    const tempos = [0, 2.5, 6, 9, 12];
    expect(inicioDoAlvo(r, tempos, 0, "titulo")).toBe(0); expect(inicioDoAlvo(r, tempos, 0, "t2")).toBe(2.5); expect(inicioDoAlvo(r, tempos, 0, "t1")).toBe(6); expect(inicioDoAlvo(r, tempos, 1, "t1")).toBe(12);
    expect(inicioDoAlvo(r, tempos, 0, "t3")).toBeNull(); expect(inicioDoAlvo(r, tempos, 5, "t1")).toBeNull(); expect(inicioDoAlvo(r, [0, 1], 1, "t1")).toBeNull(); expect(inicioDoAlvo(r, [0, NaN], 0, "t2")).toBeNull();
  });
  it("põe o ponto à esquerda do alvo, no meio da altura, e nunca fora do palco", () => {
    const palco = { left: 100, top: 50, width: 600, height: 400 };
    expect(pontoDoPonteiro({ left: 140, top: 150, width: 500, height: 40 }, palco)).toEqual({ x: 30, y: 120 });
    expect(pontoDoPonteiro({ left: 100, top: 40, width: 500, height: 10 }, palco)).toEqual({ x: 10, y: 10 });
    expect(pontoDoPonteiro({ left: 900, top: 900, width: 10, height: 10 }, palco)).toEqual({ x: 590, y: 390 });
    expect(pontoDoPonteiro({ left: 0, top: 0, width: 0, height: 0 }, { left: 0, top: 0, width: 0, height: 0 })).toEqual({ x: 10, y: 10 });
  });
  it("o holofote só recua o que já foi dito", () => {
    expect(opacidadeDoTopico({ aceso: false, visto: false, holofote: true })).toBe(0.18); expect(opacidadeDoTopico({ aceso: true, visto: true, holofote: true })).toBe(1);
    expect(opacidadeDoTopico({ aceso: false, visto: true, holofote: true })).toBe(0.5); expect(opacidadeDoTopico({ aceso: false, visto: true, holofote: false })).toBe(1);
  });
});

describe("pergunta sobre o ponto que está na tela", () => {
  const slide = { titulo: "A ideia central", topicos: [{ id: "t1", texto: "Primeiro ponto" }, { id: "t2", texto: "Segundo\n  ponto, com \"aspas\"" }] };
  it("cita o vídeo, o slide e o tópico da vez, e termina pronta para a pessoa continuar", () => {
    expect(perguntaSobreOPonto({ video: "Fotossíntese", slide, alvo: "t1" })).toBe("No vídeo “Fotossíntese”, no slide “A ideia central”, sobre o ponto “Primeiro ponto”: ");
    expect(perguntaSobreOPonto({ video: "Fotossíntese", slide, alvo: "t2" })).toBe("No vídeo “Fotossíntese”, no slide “A ideia central”, sobre o ponto “Segundo ponto, com 'aspas'”: ");
  });
  it("no título, sem alvo ou com alvo que o slide não tem, fala só do slide; sem nome do vídeo, não inventa um", () => {
    for (const alvo of ["titulo", null, undefined, "nao-existe"]) expect(perguntaSobreOPonto({ video: "V", slide, alvo })).toBe("No vídeo “V”, no slide “A ideia central”: ");
    expect(perguntaSobreOPonto({ slide, alvo: "t1" })).toBe("No vídeo, no slide “A ideia central”, sobre o ponto “Primeiro ponto”: ");
    expect(perguntaSobreOPonto({ video: "  ", slide: { titulo: "", topicos: [] }, alvo: "x" })).toBe("No vídeo: ");
  });
  it("trecho comprido é cortado no teto, em uma linha só", () => {
    const r = perguntaSobreOPonto({ video: "V", slide: { titulo: "S", topicos: [{ id: "a", texto: "palavra ".repeat(80) }] }, alvo: "a" });
    const trecho = /sobre o ponto “([^”]*)”/.exec(r)![1]!;
    expect(trecho.length).toBeLessThanOrEqual(MAX_TRECHO_DA_PERGUNTA); expect(trecho.endsWith("…")).toBe(true); expect(r).not.toContain("\n");
  });
});
