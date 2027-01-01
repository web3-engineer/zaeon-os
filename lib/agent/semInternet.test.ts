import { describe, expect, it } from "vitest";
import { INSTRUCAO_SEM_INTERNET, PREFERENCIAS_PADRAO, TOOLS_DE_INTERNET, blocoDasPreferencias, ehPadrao, lerPreferencias, semAsDeInternet } from "./preferenciasDoTurno";
import { TOOLS_BASE, TOOLS_POR_HABILIDADE, toolsPermitidas } from "@/lib/agents/capacidades";
import { camposMudados, diferencas } from "@/lib/aparelho/historicoDeAjustes";

describe("ajuste “Não buscar na internet”", () => {
  it("só o valor verdadeiro do cliente liga; ligado, deixa de ser o padrão (e o turno não usa a resposta guardada)", () => {
    expect(lerPreferencias({ semInternet: true })).toEqual({ ...PREFERENCIAS_PADRAO, semInternet: true });
    for (const v of ["true", 1, "sim", null, undefined, {}]) expect(lerPreferencias({ semInternet: v })).toEqual(PREFERENCIAS_PADRAO);
    expect(ehPadrao(lerPreferencias({ semInternet: true }))).toBe(false); expect(ehPadrao(PREFERENCIAS_PADRAO)).toBe(true);
  });
  it("tira do portão as ferramentas de rede e só elas", () => {
    const todas = toolsPermitidas(["literature"]), sem = semAsDeInternet(todas);
    for (const t of TOOLS_DE_INTERNET) { expect(todas.has(t)).toBe(true); expect(sem.has(t)).toBe(false); }
    expect(sem.size).toBe(todas.size - TOOLS_DE_INTERNET.length);
    for (const t of ["memory_search", "ler_anexo", "buscar_no_guardado", "calcular", "descrever_imagem"]) expect(sem.has(t)).toBe(true);
    expect(todas.has("web_search")).toBe(true); // o conjunto original não é mexido
  });
  it("toda ferramenta da lista existe de verdade no catálogo (um nome trocado lá quebra aqui, não em silêncio)", () => {
    const conhecidas = new Set<string>([...TOOLS_BASE, ...Object.values(TOOLS_POR_HABILIDADE).flat()]);
    for (const t of TOOLS_DE_INTERNET) expect(conhecidas.has(t)).toBe(true);
    // e nenhuma ferramenta do catálogo com cara de rede ficou de fora da lista
    const comCaraDeRede = [...conhecidas].filter((t) => /web|url|baixar|literature|book_search|consultar_composto|descrever_video|http|fetch/.test(t));
    expect(comCaraDeRede.sort()).toEqual([...TOOLS_DE_INTERNET].sort());
  });
  it("a instrução entra no contexto só com o ajuste ligado, e o histórico de ajustes conta a mudança", () => {
    expect(blocoDasPreferencias({ ...PREFERENCIAS_PADRAO, semInternet: true })).toBe(INSTRUCAO_SEM_INTERNET); expect(blocoDasPreferencias(PREFERENCIAS_PADRAO)).toBe("");
    const a = PREFERENCIAS_PADRAO, b = { ...PREFERENCIAS_PADRAO, semInternet: true };
    expect(camposMudados(a, b)).toEqual(["semInternet"]); expect(camposMudados(a, { ...a, semInternet: false })).toEqual([]);
    expect(diferencas(a, b)).toEqual(['"Não buscar na internet": ligado.']); expect(diferencas(b, a)).toEqual(['"Não buscar na internet": desligado.']);
  });
});
