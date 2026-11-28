import { describe, it, expect } from "vitest";
import { contaNaoLida, filtroNaoLidas, tique } from "./leitura";

const EU = "a".repeat(24), OUTRO = "b".repeat(24);
const t = (iso: string) => new Date(iso);

describe("contaNaoLida", () => {
  it("minha mensagem nunca é não lida", () => {
    expect(contaNaoLida({ autorTipo: "humano", autorId: EU, createdAt: t("2026-11-28T10:00:00Z") }, EU, null)).toBe(false);
  });
  it("linha de sistema não conta", () => {
    expect(contaNaoLida({ autorTipo: "sistema", autorId: "aura", createdAt: t("2026-11-28T10:00:00Z") }, EU, null)).toBe(false);
  });
  it("mensagem de agente depois do lidoAte conta; antes, não", () => {
    const m = { autorTipo: "agente", autorId: "aura", createdAt: t("2026-11-28T10:00:00Z") };
    expect(contaNaoLida(m, EU, t("2026-11-28T09:00:00Z"))).toBe(true);
    expect(contaNaoLida(m, EU, t("2026-11-28T10:00:00Z"))).toBe(false);
  });
  it("sem lidoAte (nunca abriu) → conta", () => {
    expect(contaNaoLida({ autorTipo: "humano", autorId: OUTRO, createdAt: t("2026-11-28T10:00:00Z") }, EU, null)).toBe(true);
  });
});

describe("filtroNaoLidas (a mesma regra, no where do Prisma)", () => {
  it("com lidoAte", () => {
    const lido = t("2026-11-28T09:00:00Z");
    expect(filtroNaoLidas("c1", EU, lido)).toEqual({ canalId: "c1", autorId: { not: EU }, autorTipo: { not: "sistema" }, createdAt: { gt: lido } });
  });
  it("sem lidoAte não filtra por data", () => {
    expect(filtroNaoLidas("c1", EU, null)).toEqual({ canalId: "c1", autorId: { not: EU }, autorTipo: { not: "sistema" } });
  });
});

describe("tique", () => {
  const minha = { autorId: EU, createdAt: "2026-11-28T10:00:00.000Z" };
  it("mensagem dos outros → sem tique", () => {
    expect(tique({ autorId: OUTRO, createdAt: minha.createdAt }, EU, { tipo: "pessoa", lidoAte: null, agenteRespondeuEm: null })).toBeNull();
  });
  it("grupo → sem tique", () => {
    expect(tique(minha, EU, { tipo: "grupo", lidoAte: "2026-11-28T11:00:00.000Z", agenteRespondeuEm: null })).toBeNull();
  });
  it("pessoa leu depois → lida; antes → enviada", () => {
    expect(tique(minha, EU, { tipo: "pessoa", lidoAte: "2026-11-28T10:00:00.000Z", agenteRespondeuEm: null })).toBe("lida");
    expect(tique(minha, EU, { tipo: "pessoa", lidoAte: "2026-11-28T09:59:59.000Z", agenteRespondeuEm: null })).toBe("enviada");
  });
  it("agente respondeu depois → lida; ainda não → enviada", () => {
    expect(tique(minha, EU, { tipo: "agente", lidoAte: null, agenteRespondeuEm: "2026-11-28T10:00:05.000Z" })).toBe("lida");
    expect(tique(minha, EU, { tipo: "agente", lidoAte: null, agenteRespondeuEm: null })).toBe("enviada");
  });
});
