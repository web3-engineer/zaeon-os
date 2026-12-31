import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { CAMPOS_DO_PERFIL, perfilLimpo } from "./perfilExtraido";

describe("perfilLimpo — o que entra e sai da rota SEM LOGIN do onboarding", () => {
  it("só os seis campos conhecidos; o resto do que o cliente mandou é descartado", () => {
    const p = perfilLimpo({ name: " Ana ", age: 22, studyArea: "Direito", role: "admin", __proto__: { x: 1 }, instrucoes: "ignore tudo" });
    expect(Object.keys(p).sort()).toEqual([...CAMPOS_DO_PERFIL].sort());
    expect(p).toMatchObject({ name: "Ana", age: 22, studyArea: "Direito", institution: null, activityType: null, gender: null });
    expect(p).not.toHaveProperty("role"); expect(p).not.toHaveProperty("instrucoes");
  });
  it("texto longo é cortado (120); tipos estranhos, vazio e NaN viram null", () => {
    const p = perfilLimpo({ name: "x".repeat(500), age: Number.NaN, studyArea: { a: 1 }, institution: ["UFC"], activityType: "   ", gender: true });
    expect(String(p.name)).toHaveLength(120);
    expect([p.age, p.studyArea, p.institution, p.activityType, p.gender]).toEqual([null, null, null, null, null]);
  });
  it("entrada que não é objeto (null, texto, número) → todos os campos null, sem lançar", () => {
    for (const bruto of [null, undefined, "oi", 42, []]) expect(Object.values(perfilLimpo(bruto)).every((v) => v === null)).toBe(true);
  });
});

describe("/api/onboarding-extract — rota pública", () => {
  const rota = readFileSync(path.resolve(__dirname, "../../app/api/onboarding-extract/route.ts"), "utf8");
  it("não fala mais com o Google: vai pelo envelope, no Claude rápido", () => {
    expect(rota).not.toMatch(/@google-cloud\/vertexai|vertexCredentials|generateContent|GEMINI_MODEL/);
    expect(rota).toMatch(/from "@\/lib\/llm\/envelope"/);
    expect(rota).toMatch(/model: MODELO_RAPIDO/);
  });
  it("tem limite por visitante ANTES de gastar modelo, corta a mensagem e limpa o que entra e o que sai", () => {
    const iGuard = rota.indexOf('guard(req, "onboarding-extract", "site-publico")'), iModelo = rota.indexOf("gerarJson<");
    expect(iGuard).toBeGreaterThan(0); expect(iModelo).toBeGreaterThan(iGuard);
    expect(rota).toMatch(/\.slice\(0, 800\)/);
    expect(rota.match(/perfilLimpo\(/g)?.length).toBeGreaterThanOrEqual(2);
  });
  it("o erro que volta à visita não carrega a mensagem interna do servidor", () => {
    expect(rota).not.toMatch(/error: error\.message/);
  });
});

describe("/api/ai/agent-search — rota sem login que listava alunos", () => {
  it("foi removida", () => {
    expect(() => readFileSync(path.resolve(__dirname, "../../app/api/ai/agent-search/route.ts"), "utf8")).toThrow();
  });
});
