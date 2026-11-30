import { describe, it, expect, afterEach, vi } from "vitest";
import { trilhaDoTrabalho, elegivel } from "./elegibilidade";

afterEach(() => vi.unstubAllEnvs());

describe("trilhaDoTrabalho", () => {
  it("o cursoId do pedido manda", () => {
    expect(trilhaDoTrabalho({ titulo: "Receitas", texto: "bolo", pedidoCursoId: "solana-basico" })).toBe("solana-basico");
  });
  it("sem pedido: pelo tema (título + começo do texto) — só com a trilha ligada", () => {
    vi.stubEnv("QUEST_PROVA", "1");
    expect(trilhaDoTrabalho({ titulo: "Meu estudo", texto: "Contas e transações na Solana" })).toBe("solana-basico");
    expect(trilhaDoTrabalho({ titulo: "Receitas", texto: "bolo de cenoura" })).toBeNull();
    vi.stubEnv("QUEST_PROVA", "0");
    expect(trilhaDoTrabalho({ titulo: "Meu estudo", texto: "Solana" })).toBeNull();
  });
});

describe("elegivel", () => {
  const nos = [{ id: "mod:0", titulo: "A" }, { id: "mod:1", titulo: "B" }, { id: "mod:2", titulo: "C" }];
  it("tudo aprovado → ok", () => {
    expect(elegivel(new Set(["mod:0", "mod:1", "mod:2"]), nos)).toEqual({ ok: true, faltam: [] });
  });
  it("faltando → lista o que falta (com título)", () => {
    expect(elegivel(new Set(["mod:1"]), nos)).toEqual({ ok: false, faltam: [{ id: "mod:0", titulo: "A" }, { id: "mod:2", titulo: "C" }] });
  });
  it("trilha sem módulos nunca é 'ok'", () => {
    expect(elegivel(new Set(), []).ok).toBe(false);
  });
});
