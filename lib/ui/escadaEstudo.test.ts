import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PILARES } from "@/lib/paridade/diagnostico";
import { DEGRAUS, PILARES_DA_ESCADA, proximoDegrau } from "./escadaEstudo";

const IDIOMAS = ["pt", "en", "es", "fr", "de", "zh", "ko"];
const escada = (l: string) => JSON.parse(readFileSync(`public/locales/${l}/common.json`, "utf8")).landing.escada as Record<string, unknown>;

describe("escada do estudo", () => {
  it("sete degraus, na ordem, sem chave repetida", () => {
    expect(DEGRAUS.map((d) => d.chave)).toEqual(["d1", "d2", "d3", "d4", "d5", "d6", "d7"]);
  });
  it("o que cada degrau afirma se apoia num pilar conferido por teste", () => {
    const ids = new Set(PILARES.map((p) => p.id));
    for (const d of DEGRAUS) { expect(d.pilares.length, d.chave).toBeGreaterThan(0); for (const p of d.pilares) expect(ids.has(p), `${d.chave}: ${p}`).toBe(true); }
  });
  it("as peças abertas citadas existem no repositório", () => {
    const pacote = readFileSync("package.json", "utf8"), compose = readFileSync("docker-compose.beta.yml", "utf8");
    for (const p of ['"three"', '"katex"', '"mermaid"', '"reactflow"', '"@wokwi/elements"', '"jsxgraph"']) expect(pacote, p).toContain(p);
    for (const s of ["searxng", "pgvector", "voice-engine", "latex", "sandbox-codigo", "pdf-loader"]) expect(compose, s).toContain(s);
    expect(readFileSync("pdf-loader/requirements.txt", "utf8")).toContain("opendataloader-pdf");
    for (const b of ["numpy", "sympy", "matplotlib"]) expect(readFileSync("services/sandbox-codigo/requirements.txt", "utf8"), b).toContain(b);
    expect(readFileSync("services/latex/Dockerfile", "utf8").toLowerCase()).toContain("tectonic");
  });
  it.each(IDIOMAS)("%s tem todos os textos, sem nenhum vazio", (l) => {
    const e = escada(l);
    for (const k of ["titulo", "sub", "aprofundar", "pecas"]) expect(String(e[k] ?? "").trim(), `${l}.${k}`).not.toBe("");
    for (const d of DEGRAUS) for (const k of ["t", "r", "d"]) expect(String((e[d.chave] as Record<string, string>)?.[k] ?? "").trim(), `${l}.${d.chave}.${k}`).not.toBe("");
    for (const p of PILARES_DA_ESCADA) for (const k of ["t", "d"]) expect(String((e.pilares as Record<string, Record<string, string>>)?.[p]?.[k] ?? "").trim(), `${l}.pilares.${p}.${k}`).not.toBe("");
  });
  it("a subida automática dá a volta", () => {
    expect(proximoDegrau(0)).toBe(1); expect(proximoDegrau(6)).toBe(0); expect(proximoDegrau(-3)).toBe(1); expect(proximoDegrau(2, 0)).toBe(0);
  });
});
