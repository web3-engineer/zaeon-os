import { describe, expect, it } from "vitest";
import { COMANDO, lerIssues, semelhanca, triagemEmMarkdown, triar } from "./triagemDeIssues";

const JSON_GH = JSON.stringify([
  { number: 12, title: "App crasha ao abrir o estudo no Safari", body: "Passos para reproduzir:\n1. Abrir o estudo\nEsperado: abrir. Versão 2.1, Safari 17.", labels: [{ name: "bug" }] },
  { number: 15, title: "Crash ao abrir estudo no Safari", body: "Trava tudo.", labels: [] },
  { number: 20, title: "Adicionar exportação para PDF", body: "Seria bom.", labels: [{ name: "enhancement" }] },
  { number: 21, title: "Como faço para mudar o idioma?", body: "", labels: [] },
  { number: 22, title: "Typo no README", body: "Linha 3.", labels: ["docs"] },
  { number: 23, title: "Erro ao salvar a nota", body: "Clico em salvar e dá erro.", labels: [] },
  { number: 23, title: "repetida pelo número", body: "", labels: [] }, { title: "" }, null,
]);
describe("triagem de issues", () => {
  it("lê o JSON do gh e a lista por linha; ignora o que não é issue e número repetido", () => {
    const { issues } = lerIssues(JSON_GH); expect(issues.map((i) => i.numero)).toEqual([12, 15, 20, 21, 22, 23]); expect(issues[0].etiquetas).toEqual(["bug"]); expect(issues[4].etiquetas).toEqual(["docs"]);
    expect(lerIssues("#3 Botão não funciona\n7: Pedido de tema escuro\n- item sem número\n\n[]").issues).toEqual([{ numero: 3, titulo: "Botão não funciona", corpo: "", etiquetas: [] }, { numero: 7, titulo: "Pedido de tema escuro", corpo: "", etiquetas: [] }, { numero: 3, titulo: "item sem número", corpo: "", etiquetas: [] }].filter((_, i) => i < 2));
    expect(lerIssues("").issues).toEqual([]); expect(lerIssues(undefined as never).issues).toEqual([]); expect(lerIssues("[quebrado").issues.length).toBe(1); expect(COMANDO).toContain("--json number,title,body,labels");
  });
  it("mede a semelhança pelas palavras que importam", () => {
    expect(semelhanca("App crasha ao abrir o estudo no Safari", "Crash ao abrir estudo no Safari")).toBeGreaterThan(0.55); expect(semelhanca("Erro ao salvar a nota", "Adicionar exportação para PDF")).toBe(0); expect(semelhanca("", "x")).toBe(0);
  });
  it("classifica tipo e prioridade, diz por quê e o que falta; agrupa as duplicadas na mais antiga", () => {
    const t = triar(JSON_GH), por = Object.fromEntries(t.issues.map((i) => [i.numero, i]));
    expect(t.contagem).toEqual({ defeito: 3, pedido: 1, pergunta: 1, documentacao: 1, outro: 0 }); expect(t.grupos).toEqual([{ principal: 12, duplicadas: [15] }]); expect(por[15].duplicadaDe).toBe(12); expect(por[12].duplicadaDe).toBeUndefined();
    expect(por[12]).toMatchObject({ tipo: "defeito", prioridade: "alta", falta: [] }); expect(por[12].porque).toBe('Fala em "crasha".');
    expect(por[23]).toMatchObject({ tipo: "defeito", prioridade: "media", porque: "Defeito sem sinal de gravidade no texto.", falta: ["Faltam os passos para reproduzir.", "Falta dizer o que era esperado.", "Falta a versão ou o ambiente (navegador, sistema)."] });
    expect(por[20]).toMatchObject({ tipo: "pedido", prioridade: "media", falta: ["O pedido é curto: falta dizer o problema que ele resolve."] }); expect(por[21]).toMatchObject({ tipo: "pergunta", prioridade: "baixa", falta: ["Não tem descrição, só o título."] }); expect(por[22]).toMatchObject({ tipo: "documentacao", prioridade: "baixa", porque: "Parece ajuste pequeno." });
    expect(t.issues.map((i) => i.prioridade)).toEqual(["alta", "alta", "media", "media", "baixa", "baixa"]);
    expect(triar("#1 Vulnerabilidade de segurança no login\n#2 Pedido: suporte a pagamento por pix").issues.map((i) => [i.tipo, i.prioridade])).toEqual([["outro", "alta"], ["pedido", "media"]]);
  });
  it("o relatório sai por prioridade, sem repetir as duplicadas, e não deixa título virar marcação", () => {
    const r = triagemEmMarkdown(triar(JSON_GH), { agora: new Date("2026-12-31T12:00:00Z") });
    expect(r.startsWith("# Triagem de issues\n\nFeita em 2026-12-31, na Zaeon, sobre 6 issues. É leitura das palavras de cada issue: não foi conferida contra o código.")).toBe(true);
    expect(r).toContain("## Prováveis duplicadas\n\n- \\#12 recebe \\#15"); expect(r).toContain("## Prioridade alta\n\n- **\\#12** App crasha ao abrir o estudo no Safari (Defeito). Fala em \"crasha\".\n\n## Prioridade média"); expect(r).not.toContain("**\\#15**"); expect(r).toContain("  - Faltam os passos para reproduzir.");
    expect(triagemEmMarkdown(triar("#1 Um `título` <b>com</b> # marcas"))).toContain("Um \\`título\\` \\<b\\>com\\</b\\> \\# marcas"); expect(triagemEmMarkdown(triar(""))).toBe("");
  });
});
