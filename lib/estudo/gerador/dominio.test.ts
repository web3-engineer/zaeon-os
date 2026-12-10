import { describe, expect, it, vi } from "vitest";
import { detectarDominio, dominioPorPalavras } from "./dominio";
import type { GenJson } from "@/lib/map/gatekeeper";

describe("dominioPorPalavras", () => {
  it.each([
    ["API de pagamentos com Next.js", "codigo"],
    ["Estação meteorológica com ESP32", "hardware"],
    ["Anatomia do crânio", "saude"],
    ["Revisão sistemática sobre sono", "pesquisa"],
    ["Horta comunitária no bairro", "projeto"],
    ["Origami", "geral"],
  ])("%s → %s", (tema, dom) => {
    expect(dominioPorPalavras(tema)).toBe(dom);
  });
  it("palavra inteira: \"apparel\" não é código, \"Sensores\" não precisa de acento", () => {
    expect(dominioPorPalavras("Moda apparel")).toBe("geral");
    expect(dominioPorPalavras("clinica de rua")).toBe("saude");
  });
});

describe("detectarDominio", () => {
  const gen = (v: unknown): GenJson => (async () => v) as GenJson;
  it("o modelo decide quando responde um dos 6", async () => {
    expect(await detectarDominio("Origami", gen({ dominio: "saude" }))).toBe("saude");
  });
  it("resposta fora dos 6: cai nas palavras", async () => {
    expect(await detectarDominio("Anatomia do crânio", gen({ dominio: "xyz" }))).toBe("saude");
  });
  it("modelo que lança: cai nas palavras", async () => {
    const g = vi.fn(async () => { throw new Error("fora"); }) as unknown as GenJson;
    expect(await detectarDominio("API com React", g)).toBe("codigo");
  });
});
