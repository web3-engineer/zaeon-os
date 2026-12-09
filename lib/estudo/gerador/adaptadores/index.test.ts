import { describe, expect, it } from "vitest";
import { adaptadorDe } from "./index";
import { DOMINIOS } from "../tipos";

describe("adaptadores", () => {
  it("os 6 domínios, nesta ordem", () => {
    expect(DOMINIOS).toEqual(["codigo", "hardware", "saude", "pesquisa", "projeto", "geral"]);
  });
  it.each(DOMINIOS.map((d) => [d]))("%s: prompts, provas e partes coerentes", (d) => {
    const a = adaptadorDe(d);
    expect(a.dominio).toBe(d);
    expect(a.promptEsqueleto.length).toBeGreaterThan(80);
    expect(a.promptLicao.length).toBeGreaterThan(80);
    expect(a.tiposDeProva).toContain(a.provaFinal);
    expect(a.tiposDeParte.length).toBeGreaterThan(0);
    expect(a.codigoRoda).toBe(d === "codigo");
  });
  it("rótulos em português", () => {
    expect(DOMINIOS.map((d) => adaptadorDe(d).rotulo)).toEqual(["Código", "Hardware", "Saúde", "Pesquisa", "Projeto", "Geral"]);
  });
  it("partes de cada domínio", () => {
    expect(adaptadorDe("codigo").tiposDeParte).toEqual(["pasta", "arquivo"]);
    expect(adaptadorDe("hardware").tiposDeParte).toEqual(["subsistema", "peca", "teste"]);
    expect(adaptadorDe("saude").tiposDeParte).toEqual(["sistema", "estrutura", "caso"]);
    expect(adaptadorDe("pesquisa").tiposDeParte).toEqual(["pergunta", "hipotese", "evidencia", "metodo", "resultado"]);
  });
});
