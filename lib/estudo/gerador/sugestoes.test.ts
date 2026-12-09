import { describe, expect, it, vi } from "vitest";
import { SUGESTOES_DA_CASA, sugerir } from "./sugestoes";
import type { GenJson } from "@/lib/map/gatekeeper";

const gen = (v: unknown) => vi.fn(async () => v) as unknown as GenJson;

describe("sugerir", () => {
  it("as da casa: 5, uma por domínio menos geral, 'Popular na Zaeon'", () => {
    expect(SUGESTOES_DA_CASA).toHaveLength(5);
    expect(SUGESTOES_DA_CASA.every((s) => s.porque === "Popular na Zaeon")).toBe(true);
  });
  it("sem sinais → as da casa, sem chamar o modelo", async () => {
    const g = gen({});
    expect(await sugerir({ estudos: [] }, g)).toEqual(SUGESTOES_DA_CASA);
    expect(g).not.toHaveBeenCalled();
  });
  it("modelo com 2 sugestões → as da casa", async () => {
    expect(await sugerir({ estudos: ["Solana"] }, gen({ sugestoes: [{ tema: "Anchor", porque: "x" }, { tema: "Pix", porque: "y" }] }))).toEqual(SUGESTOES_DA_CASA);
  });
  it("modelo com 4 válidas (e lixo no meio) → as 4", async () => {
    const r = await sugerir({ estudos: ["Solana"] }, gen({ sugestoes: [
      { tema: "Programas Anchor", porque: "você estudou Solana" }, { tema: "ab", porque: "curto" }, { tema: "Tokens SPL", porque: "você estudou Solana" },
      { tema: "Carteiras", porque: "z".repeat(200) }, { tema: "Oráculos", porque: "você estudou Solana" }, { tema: "Pagamentos com Pix", porque: "porque sim" },
    ] }));
    expect(r.map((s) => s.tema)).toEqual(["Programas Anchor", "Tokens SPL", "Oráculos", "Pagamentos com Pix"]);
  });
  it("modelo que lança → as da casa", async () => {
    expect(await sugerir({ estudos: ["x"] }, (async () => { throw new Error("fora"); }) as unknown as GenJson)).toEqual(SUGESTOES_DA_CASA);
  });
  it("mais de 5 válidas → as 5 primeiras", async () => {
    const lista = Array.from({ length: 7 }, (_, i) => ({ tema: `Tema ${i}`, porque: "ok" }));
    expect(await sugerir({ estudos: ["x"] }, gen({ sugestoes: lista }))).toHaveLength(5);
  });
});
