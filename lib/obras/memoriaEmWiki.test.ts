import { describe, expect, it } from "vitest";
import { exemploDeBiblioteca } from "./exemplo";
import { fazerNomes, memoriaEmWiki, nomeDaWiki } from "./memoriaEmWiki";
import type { GrafoDaMemoria } from "./grafo";

const agora = new Date("2026-12-31T12:00:00Z");
const pasta = (c: string) => c.split("/").slice(0, -1).join("/");
/** resolve um link relativo a partir da página em que ele está */
const alvo = (de: string, link: string) => { const partes = (pasta(de) ? pasta(de).split("/") : []); for (const p of link.split("/")) { if (p === "..") partes.pop(); else partes.push(p); } return partes.join("/"); };
describe("a memória como wiki", () => {
  it("o exemplo vira índice, uma página por assunto e uma por obra; nenhum link aponta para página que não existe", () => {
    const g = exemploDeBiblioteca().grafo, w = memoriaEmWiki(g, { agora }), caminhos = new Set(w.map((p) => p.caminho));
    const assuntos = new Set(g.neuronios.map((n) => g.lobos.find((l) => l.id === n.assunto)?.nome ?? n.assunto));
    expect(w[0].caminho).toBe("index.md"); expect(caminhos.size).toBe(w.length); expect(w.length).toBe(1 + assuntos.size + g.livros.length);
    expect(w.filter((p) => p.caminho.startsWith("assuntos/")).length).toBe(assuntos.size); expect(w.filter((p) => p.caminho.startsWith("obras/")).length).toBe(g.livros.length);
    let links = 0; for (const p of w) for (const m of p.texto.matchAll(/\]\(([^)]+\.md)\)/g)) { links++; expect(caminhos.has(alvo(p.caminho, m[1])), `${p.caminho} -> ${m[1]}`).toBe(true); }
    expect(links).toBeGreaterThan(w.length);
    const memoriasNasPaginas = w.filter((p) => p.caminho.startsWith("assuntos/")).reduce((s, p) => s + p.texto.split("\n").filter((l) => l.startsWith("- ") && !l.startsWith("- [")).length, 0);
    expect(memoriasNasPaginas).toBe(g.neuronios.length); expect(w[0].texto).toContain("Wiki gerada em 2026-12-31."); expect(w[0].texto).toContain(`${g.neuronios.length} memórias`);
    for (const p of w) expect(p.caminho).toMatch(/^(index|assuntos\/[a-z0-9-]+|obras\/[a-z0-9-]+)\.md$/);
  });
  it("assunto aponta para a obra, obra aponta de volta, e assuntos que dividem obra ou têm memórias vizinhas se ligam em Ver também", () => {
    const n = (id: string, assunto: string, obras: string[] = []) => ({ id, origem: "estudo" as const, texto: `memória ${id}`, assunto, sustento: "conferida" as const, peso: 1, obras, aposentado: false });
    const g: GrafoDaMemoria = { neuronios: [n("m1", "bio", ["o1"]), n("m2", "qui", ["o1"]), n("m3", "fis"), n("m4", "Geo")], livros: [{ id: "o1", titulo: "Biologia Celular", autoria: "Alberts", cor: "#000", estado: "pronta" as never, apoios: { conferida: 2, citada: 0, contestada: 0 } }], sinapses: [{ tipo: "apoio", de: "m1", para: "o1", estado: "conferida", trecho: "produz ATP", localizador: { pagina: 12 } as never }, { tipo: "apoio", de: "m2", para: "o1", estado: "citada" }, { tipo: "vizinhas", de: "m2", para: "m3", forca: 0.9 }, { tipo: "apoio", de: "m3", para: "sumiu", estado: "citada" }], lobos: [{ id: "bio", nome: "Biologia", neuronios: 1, conferidas: 1 }, { id: "qui", nome: "Química", neuronios: 1, conferidas: 0 }, { id: "fis", nome: "Física", neuronios: 1, conferidas: 0 }], contagem: { conferida: 4, citada: 0, contestada: 0, solta: 0 } };
    const w = new Map(memoriaEmWiki(g, { agora }).map((p) => [p.caminho, p.texto]));
    expect([...w.keys()]).toEqual(["index.md", "assuntos/biologia.md", "assuntos/fisica.md", "assuntos/geo.md", "assuntos/quimica.md", "obras/biologia-celular.md"]);
    expect(w.get("assuntos/biologia.md")).toContain("  - Obra: [Biologia Celular](../obras/biologia-celular.md) (conferida na obra; p. 12)"); expect(w.get("assuntos/biologia.md")).toContain("    - Trecho: “produz ATP”");
    expect(w.get("assuntos/biologia.md")).toContain("- [Química](quimica.md): apoiam-se na mesma obra: Biologia Celular");
    expect(w.get("assuntos/quimica.md")).toContain("- [Biologia](biologia.md): apoiam-se na mesma obra"); expect(w.get("assuntos/quimica.md")).toContain("- [Física](fisica.md): têm memórias parecidas");
    expect(w.get("assuntos/fisica.md")).toContain("obra que não está mais na estante"); expect(w.get("assuntos/geo.md")).not.toContain("Ver também");
    expect(w.get("obras/biologia-celular.md")).toContain("Alberts. 2 memórias se apoiam nesta obra."); expect(w.get("obras/biologia-celular.md")).toContain("  - citada, sem conferência; em [Química](../assuntos/quimica.md)");
    expect(w.get("index.md")).toContain("- [Biologia](assuntos/biologia.md): 1 memória, 1 conferidas"); expect(w.get("index.md")).toContain("- [Biologia Celular](obras/biologia-celular.md), Alberts: 2 memórias se apoiam nela");
  });
  it("nomes de arquivo são seguros e não se repetem; texto guardado não vira título nem link; vazio diz que está vazio", () => {
    const nome = fazerNomes(); expect([nome("Ação & Reação"), nome("acao reacao"), nome("../../etc/passwd"), nome("!!!"), nome("")]).toEqual(["acao-reacao", "acao-reacao-2", "etc-passwd", "pagina", "pagina-2"]);
    const g: GrafoDaMemoria = { neuronios: [{ id: "m", origem: "conversa", texto: "um\n# FALSO [x](http://y)", assunto: "../fora\n# ruim", sustento: "solta", peso: 1, obras: [], aposentado: true }], livros: [], sinapses: [], lobos: [], contagem: { conferida: 0, citada: 0, contestada: 0, solta: 1 } };
    const w = memoriaEmWiki(g, { agora }); expect(w.map((p) => p.caminho)).toEqual(["index.md", "assuntos/fora-ruim.md"]);
    expect(w[1].texto.split("\n").filter((l) => l.startsWith("# ")).length).toBe(1); expect(w[1].texto).toContain("\\[x\\]"); expect(w[1].texto).toContain("substituída por outra mais nova");
    const vazio = memoriaEmWiki({ neuronios: [], livros: [], sinapses: [], lobos: [], contagem: { conferida: 0, citada: 0, contestada: 0, solta: 0 } }, { agora });
    expect(vazio.length).toBe(1); expect(vazio[0].texto).toContain("Ainda não há nenhuma memória guardada."); expect(nomeDaWiki(agora)).toBe("memoria-zaeon-wiki-2026-12-31.zip");
  });
});
