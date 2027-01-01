import { describe, expect, it } from "vitest";
import { exemploDeBiblioteca } from "./exemplo";
import { memoriaEmMarkdown, nomeDoArquivoDaMemoria } from "./memoriaEmArquivo";
import type { GrafoDaMemoria } from "./grafo";

const agora = new Date("2026-12-31T12:00:00Z");
describe("a memória em arquivo aberto", () => {
  it("o exemplo sai inteiro: toda memória aparece, por assunto, com a contagem do topo", () => {
    const g = exemploDeBiblioteca().grafo, md = memoriaEmMarkdown(g, { agora });
    expect(md.startsWith("# Memória na Zaeon\n")).toBe(true); expect(md).toContain("Baixado em 2026-12-31.");
    expect(md).toContain(`${g.neuronios.length} memórias`);
    expect(md.split("\n").filter((l) => l.startsWith("- ")).length).toBe(g.neuronios.length);
    expect(md.split("\n").filter((l) => l.startsWith("## ")).length).toBe(new Set(g.neuronios.map((n) => n.assunto?.trim() || "Sem assunto")).size);
    for (const l of g.lobos) if (g.neuronios.some((n) => n.assunto === l.id)) expect(md).toContain(`## ${l.nome}`);
    expect(md.split("\n").filter((l) => l.startsWith("  - Obra: ")).length).toBe(g.sinapses.filter((x) => x.tipo === "apoio" && g.neuronios.some((n) => n.id === x.de)).length);
    expect(md).toContain("não muda o que os agentes guardam"); expect(nomeDoArquivoDaMemoria(agora)).toBe("memoria-zaeon-2026-12-31.md");
  });
  it("a obra vem com estado, lugar e trecho; a obra que sumiu da estante é dita", () => {
    const g: GrafoDaMemoria = { neuronios: [{ id: "m1", origem: "estudo", texto: "A mitocôndria produz ATP.", assunto: "Biologia", sustento: "conferida", peso: 1, obras: ["o1", "o2"], em: "2026-11-02T10:00:00Z", aposentado: false }], livros: [{ id: "o1", titulo: "Biologia Celular", autoria: "Alberts", cor: "#fff", estado: "conferida" as never, apoios: { conferida: 1, citada: 0, contestada: 0 } }], sinapses: [{ tipo: "apoio", de: "m1", para: "o1", estado: "conferida", trecho: "produz a maior parte do ATP", localizador: { pagina: 12, secao: "Cap. 3" } }, { tipo: "apoio", de: "m1", para: "o2", estado: "citada" }], lobos: [], contagem: { conferida: 1, citada: 0, contestada: 0, solta: 0 } };
    const md = memoriaEmMarkdown(g, { agora });
    expect(md).toContain("1 memória:"); expect(md).toContain("## Biologia");
    expect(md).toContain("  - Dos estudos; 2026-11-02; Conferida na obra");
    expect(md).toContain("  - Obra: Biologia Celular, Alberts (conferida na obra; Cap. 3, p. 12)"); expect(md).toContain("    - Trecho: “produz a maior parte do ATP”");
    expect(md).toContain("  - Obra: obra que não está mais na estante (citada, sem conferência)");
  });
  it("texto guardado não vira título, link nem linha nova no arquivo; vazio diz que está vazio", () => {
    const g: GrafoDaMemoria = { neuronios: [{ id: "m", origem: "conversa", texto: "linha um\n# TÍTULO FALSO\n- item [clique](http://x) <b>", assunto: "## assunto\nruim", sustento: "solta", peso: 1, obras: [], aposentado: true }], livros: [], sinapses: [], lobos: [], contagem: { conferida: 0, citada: 0, contestada: 0, solta: 1 } };
    const md = memoriaEmMarkdown(g, { agora }), ls = md.split("\n");
    expect(ls.filter((l) => l.startsWith("# ")).length).toBe(1); expect(ls.filter((l) => l.startsWith("## ")).length).toBe(1);
    expect(md).toContain("\\[clique\\]"); expect(md).toContain("\\<b\\>"); expect(md).toContain("substituída por outra mais nova");
    expect(memoriaEmMarkdown({ neuronios: [], livros: [], sinapses: [], lobos: [], contagem: { conferida: 0, citada: 0, contestada: 0, solta: 0 } }, { agora })).toContain("Ainda não há nenhuma memória guardada.");
  });
});
