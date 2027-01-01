import { describe, expect, it } from "vitest";
import { INSTRUCAO_SO_CONSULTA, PREFERENCIAS_PADRAO, blocoDasPreferencias, ehPadrao, lerPreferencias, soAsDeConsulta } from "./preferenciasDoTurno";
import { TOOLS_BASE, TOOLS_POR_HABILIDADE } from "@/lib/agents/capacidades";
import { getTool, registrarBaixarParaBase } from "./runtime";
import { camposMudados, diferencas } from "@/lib/aparelho/historicoDeAjustes";

describe("ajuste “Só consultar, sem criar nem alterar”", () => {
  it("só o valor verdadeiro do cliente liga; ligado, deixa de ser o padrão e a instrução entra no contexto", () => {
    expect(lerPreferencias({ soConsulta: true })).toEqual({ ...PREFERENCIAS_PADRAO, soConsulta: true });
    for (const v of ["true", 1, null, {}]) expect(lerPreferencias({ soConsulta: v })).toEqual(PREFERENCIAS_PADRAO);
    expect(ehPadrao(lerPreferencias({ soConsulta: true }))).toBe(false);
    expect(blocoDasPreferencias({ ...PREFERENCIAS_PADRAO, soConsulta: true })).toContain(INSTRUCAO_SO_CONSULTA);
    expect(blocoDasPreferencias(PREFERENCIAS_PADRAO)).toBe("");
  });
  it("tira do turno tudo que não é leitura, inclusive ferramenta desconhecida; o conjunto original não muda", () => {
    const riscos: Record<string, string> = { buscar: "read", gerar: "write", apagar: "destructive" };
    const todas = new Set(["buscar", "gerar", "apagar", "sem_registro"]);
    expect([...soAsDeConsulta(todas, (t) => riscos[t])]).toEqual(["buscar"]); expect(todas.size).toBe(4);
  });
  it("com as ferramentas de verdade: gerar documento, gerar imagem e guardar na base saem; buscar e ler ficam", () => {
    // guardar na base só é registrada com o servidor configurado; aqui o registro é feito à mão (nada é chamado)
    expect(registrarBaixarParaBase({ LEITOR_PROXY_URL: "http://leitor.test", LEITOR_ALLOW: "exemplo.test", RAG_PG_URL: "postgres://teste" })).toBe(true);
    const todas = new Set<string>([...TOOLS_BASE, ...Object.values(TOOLS_POR_HABILIDADE).flat()]);
    const so = soAsDeConsulta(todas, (n) => getTool(n)?.risk);
    for (const t of ["research_generate", "studio_generate", "baixar_para_base"]) { expect(getTool(t)?.risk).toBe("write"); expect(so.has(t)).toBe(false); }
    for (const t of ["web_search", "literature_search", "memory_search"]) expect(so.has(t)).toBe(true);
  });
  it("entra no histórico dos ajustes", () => {
    const b = { ...PREFERENCIAS_PADRAO, soConsulta: true };
    expect(camposMudados(PREFERENCIAS_PADRAO, b)).toEqual(["soConsulta"]);
    expect(diferencas(PREFERENCIAS_PADRAO, b)).toEqual(['"Só consultar": ligado.']);
  });
});
