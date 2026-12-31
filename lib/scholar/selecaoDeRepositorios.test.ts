import { describe, expect, it } from "vitest";
import { CAMPOS, comando, haQuanto, lerRepos, selecaoEmMarkdown, selecionar, termosDe } from "./selecaoDeRepositorios";

const agora = new Date("2026-12-31T00:00:00Z");
const r = (fullName: string, x: Record<string, unknown> = {}) => ({ fullName, description: "", stargazersCount: 0, forksCount: 0, pushedAt: "2026-12-01T00:00:00Z", license: null, isArchived: false, isDisabled: false, isFork: false, homepage: "", hasWiki: false, hasIssues: true, language: "Python", url: `https://github.com/${fullName}`, ...x });
const LISTA = JSON.stringify([
  r("lab/protein-folding-baseline", { description: "Baseline for protein folding benchmarks", stargazersCount: 9999, license: { key: "mit", name: "MIT License" }, homepage: "https://x.org" }),
  r("ana/folding-notes", { description: "Notes", stargazersCount: 9, pushedAt: "2025-06-01T00:00:00Z" }),
  r("velho/protein-tool", { description: "Protein tool", stargazersCount: 500, pushedAt: "2020-01-01T00:00:00Z", license: { key: "apache-2.0" } }),
  r("arq/protein-folding", { isArchived: true }), r("copia/protein-folding", { isFork: true }), r("off/x", { isDisabled: true }),
  r("sem/data", { pushedAt: "", description: "protein folding dataset", stargazersCount: 99 }), r("LAB/Protein-Folding-Baseline"), { fullName: "nome invalido" }, null,
]);
describe("seleção de repositórios", () => {
  it("monta o comando sem deixar o assunto escapar das aspas e lê só o que é repositório", () => {
    expect(comando('protein "folding" $(rm) `x`')).toBe(`gh search repos "protein folding (rm) x" --limit 50 --json ${CAMPOS}`); expect(comando("")).toContain('"assunto"');
    const { repos } = lerRepos(LISTA); expect(repos.map((x) => x.nome)).toEqual(["lab/protein-folding-baseline", "ana/folding-notes", "velho/protein-tool", "arq/protein-folding", "copia/protein-folding", "off/x", "sem/data"]); expect(repos[0]).toMatchObject({ licenca: "mit", pagina: true, estrelas: 9999 });
    expect(lerRepos("não é json").repos).toEqual([]); expect(lerRepos("{}").repos).toEqual([]); expect(lerRepos(JSON.stringify([r("a/b", { url: "javascript:alert(1)", stargazersCount: -5 })])).repos[0]).toMatchObject({ url: "", estrelas: 0 });
    expect(termosDe("Dobramento de Proteínas, the C++ way")).toEqual(["dobramento", "proteinas", "c++", "way"]);
  });
  it("dá as quatro notas, ordena pelo total e tira com motivo o que não serve", () => {
    const s = selecionar(LISTA, { assunto: "protein folding", agora });
    expect(s.lidos).toBe(7); expect(s.ficam.map((x) => [x.nome, x.total])).toEqual([["lab/protein-folding-baseline", 30 + 25 + 20 + 25], ["sem/data", 0 + 13 + 9 + 25], ["ana/folding-notes", 10 + 6 + 9 + 13]]);
    expect(s.ficam[0].notas).toEqual({ manutencao: 30, uso: 25, completude: 20, relevancia: 25 }); expect(s.ficam[0].avisos).toEqual([]);
    expect(s.ficam[1].avisos).toEqual(["Não declara licença: confira antes de reaproveitar qualquer coisa.", "A busca não trouxe a data do último envio."]);
    expect(s.saem.map((x) => [x.repo.nome, x.motivo])).toEqual([["velho/protein-tool", "Está parado há mais de 4 anos."], ["arq/protein-folding", "Está arquivado: o dono não aceita mais mudanças."], ["copia/protein-folding", "É cópia (fork) de outro repositório; procure o original."], ["off/x", "Está desativado."]]);
    expect(selecionar(LISTA, { assunto: "protein folding", agora, exigirLicenca: true }).ficam.map((x) => x.nome)).toEqual(["lab/protein-folding-baseline"]);
    const semAssunto = selecionar(LISTA, { agora }); expect(semAssunto.ficam.every((x) => x.notas.relevancia === 0)).toBe(true); expect(selecionar(JSON.stringify([r("a/b", { description: "outra coisa" })]), { assunto: "protein", agora }).ficam[0].avisos).toContain("Nenhum termo do assunto aparece no nome nem na descrição.");
  });
  it("o relatório sai em tabela, com o que saiu e por quê", () => {
    expect([haQuanto(null), haQuanto(0), haQuanto(30), haQuanto(400), haQuanto(1200)]).toEqual(["data desconhecida", "esta semana", "há 30 dias", "há 13 meses", "há 3 anos"]);
    const t = selecaoEmMarkdown(selecionar(LISTA, { assunto: "protein folding", agora }), { agora });
    expect(t.startsWith("# Seleção de repositórios\n\nFeita em 2026-12-31, na Zaeon, sobre 7 resultados da busca; assunto: protein, folding. As notas vêm só dos números da busca: nenhum repositório foi aberto nem rodado.")).toBe(true);
    expect(t).toContain("| [lab/protein-folding-baseline](https://github.com/lab/protein-folding-baseline) | 100 | 30 | 25 | 20 | 25 | há 30 dias | mit |"); expect(t).toContain("| [sem/data](https://github.com/sem/data) | 47 | 0 | 13 | 9 | 25 | data desconhecida | não declara |"); expect(t).toContain("## Saem\n\n- velho/protein-tool: Está parado há mais de 4 anos.");
    expect(selecaoEmMarkdown(selecionar("[]"))).toBe("");
  });
});
