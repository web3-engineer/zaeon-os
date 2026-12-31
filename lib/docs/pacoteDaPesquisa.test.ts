import { describe, expect, it } from "vitest";
import { lerCaderno } from "./cadernoDaPesquisa";
import { arquivosDoPacote, caminhoDaNota, pacoteDaPesquisaZip } from "./pacoteDaPesquisa";

const NOTAS = ["Pergunta: A dose menor mantém o efeito?", "Leitura: Silva 2021 mostra efeito com metade da dose.", "Decisão: Testar 5 mg por causa de L1.", "Experimento: 30 amostras a 5 mg, para responder P1.", "Achado: O efeito se manteve em E1, como em L1; responde P1.", "Achado: O custo caiu [pela] metade.", "Revisão: A2 precisa de dados."].join("\n");
const agora = new Date("2026-12-31T12:00:00Z"), c = lerCaderno(NOTAS), a = arquivosDoPacote(c, { titulo: "Dose <menor>", agora });
describe("pacote da pesquisa", () => {
  it("monta uma página por afirmação e por experimento, as páginas de apoio, a trilha, o início e o JSON", () => {
    expect(Object.keys(a).sort()).toEqual(["LEIA-ME.md", "afirmacoes/A1.md", "afirmacoes/A2.md", "decisoes.md", "experimentos/E1.md", "leituras.md", "pacote.json", "perguntas.md", "revisoes.md", "trilha.md"]);
    expect(caminhoDaNota("A2")).toBe("afirmacoes/A2.md"); expect(caminhoDaNota("P1")).toBe("perguntas.md#p1"); expect(arquivosDoPacote(lerCaderno(""))).toEqual({});
  });
  it("a afirmação traz a evidência e a pergunta, com links relativos; a que não tem evidência diz isso", () => {
    expect(a["afirmacoes/A1.md"]).toContain("# A1: afirmação\n\nO efeito se manteve em E1, como em L1; responde P1.\n\nSituação: com evidência ligada.\n\n## Evidência\n\n- [E1](../experimentos/E1.md): 30 amostras a 5 mg, para responder P1.\n- [L1](../leituras.md#l1): Silva 2021 mostra efeito com metade da dose.\n\n## Responde a\n\n- [P1](../perguntas.md#p1): A dose menor mantém o efeito?");
    expect(a["afirmacoes/A2.md"]).toContain("O custo caiu \\[pela\\] metade.\n\nSituação: sem evidência ligada.\n\n## Evidência\n\nNenhuma nota de experimento ou de leitura foi ligada a esta afirmação."); expect(a["afirmacoes/A2.md"]).toContain("## Outras ligações\n\n- [R1](../revisoes.md#r1): A2 precisa de dados."); expect(a["afirmacoes/A2.md"]).toContain("## O que ficou solto\n\n- A2 é um achado sem evidência ligada");
    expect(a["experimentos/E1.md"]).toContain("## O que saiu dele\n\n- [A1](../afirmacoes/A1.md): O efeito se manteve"); expect(a["experimentos/E1.md"]).toContain("## De onde veio\n\n- [P1](../perguntas.md#p1)");
  });
  it("todo link aponta para um arquivo que existe no pacote", () => {
    for (const [nome, texto] of Object.entries(a)) { if (!nome.endsWith(".md")) continue; const base = nome.includes("/") ? nome.slice(0, nome.lastIndexOf("/") + 1) : "";
      for (const m of texto.matchAll(/\]\(([^)#]+)(#[a-z0-9]+)?\)/g)) { const alvo = (base + m[1]).replace(/[^/]+\/\.\.\//, ""); expect(Object.keys(a), `${nome} → ${m[1]}`).toContain(alvo); if (m[2]) expect(a[alvo].toLowerCase()).toContain(`## ${m[2].slice(1)}`); } }
  });
  it("o início resume, a trilha segue a ordem escrita e o JSON guarda notas, ligações e o que ficou solto", () => {
    expect(a["LEIA-ME.md"].startsWith("# Dose \\<menor\\>\n\nPacote da pesquisa, montado em 2026-12-31 na Zaeon a partir do caderno de quem pesquisou. 7 notas; 1 de 2 afirmações com evidência ligada.")).toBe(true);
    expect(a["LEIA-ME.md"]).toContain("- [A2](afirmacoes/A2.md): O custo caiu \\[pela\\] metade. (sem evidência ligada)"); expect(a["LEIA-ME.md"]).toContain("- [Perguntas](perguntas.md) (1)"); expect(a["LEIA-ME.md"]).toContain("Ele não confere se a evidência basta");
    expect(a["trilha.md"].split("\n").filter((l) => /^\d+\./.test(l)).map((l) => l.slice(0, 22))).toEqual(["1. Pergunta [P1](pergu", "2. Leitura [L1](leitur", "3. Decisão [D1](deciso", "4. Experimento [E1](ex", "5. Achado [A1](afirmac", "6. Achado [A2](afirmac", "7. Revisão [R1](reviso"]);
    const j = JSON.parse(a["pacote.json"]); expect(j).toMatchObject({ tipo: "zaeon-pacote-da-pesquisa", versao: 1, titulo: "Dose <menor>", montadoEm: "2026-12-31" }); expect(j.notas).toHaveLength(7); expect(j.afirmacoes).toEqual([{ id: "A1", evidencia: ["E1", "L1"], responde: ["P1"] }, { id: "A2", evidencia: [], responde: [] }]); expect(j.ligacoes).toContainEqual({ de: "A1", para: "E1" }); expect(j.solto.some((s: { id: string }) => s.id === "A2")).toBe(true);
    expect(arquivosDoPacote(c, { agora })["LEIA-ME.md"].startsWith("# Pesquisa sem título")).toBe(true);
  });
  it("fecha o ZIP com os mesmos arquivos; caderno vazio não gera pacote", async () => {
    const z = await pacoteDaPesquisaZip(c, { titulo: "Dose", agora }); expect(z).not.toBeNull();
    const JSZip = (await import("jszip")).default, aberto = await JSZip.loadAsync(await z!.arrayBuffer()); expect(Object.keys(aberto.files).filter((n) => !n.endsWith("/")).sort()).toEqual(Object.keys(a).sort()); expect(await aberto.file("afirmacoes/A1.md")!.async("string")).toContain("# A1: afirmação");
    expect(await pacoteDaPesquisaZip(lerCaderno(""))).toBeNull();
  });
});
