import { describe, expect, it } from "vitest";
import { lerCsv, numeroDe, resumirColunas, separadorDe, tabelaEmMarkdown } from "./tabela";
import { htmlParaMarkdown, tituloDoHtml } from "./html";
import { caminhoDoOpf, ehEpub, epubParaMarkdown, ordemDoEpub } from "./epub";
import { corpoLatex, escaparLatex, linhaLatex, markdownParaLatex } from "./mdParaLatex";
import { conversaEmMarkdown, nomeDoArquivo } from "./exportarMd";
import { ehFormatoNovo, normalizarArquivo } from "./normalizar";
import { capitulos, capitulosVtt, deixas, legendasSrt, legendasVtt, relogio } from "@/lib/videodoc/legendas";

describe("tabela em arquivo", () => {
  const csv = 'nome;idade;cidade;renda\n"Silva; Ana";31;Fortaleza;"1.234,50"\nBruno;45;Recife;2.000,00\n"Carla ""Cacá""";;Fortaleza;800\n';
  it("acha o separador e lê aspas, aspas dobradas e campo vazio", () => {
    expect(separadorDe(csv)).toBe(";");
    const t = lerCsv(csv);
    expect(t.colunas).toEqual(["nome", "idade", "cidade", "renda"]);
    expect(t.linhas[0]).toEqual(["Silva; Ana", "31", "Fortaleza", "1.234,50"]);
    expect(t.linhas[2][0]).toBe('Carla "Cacá"');
    expect(lerCsv("a,b\n1,\"x\ny\"\n").linhas).toEqual([["1", "x\ny"]]);
  });
  it("número nos dois costumes; resumo apurado pelo código", () => {
    expect([numeroDe("1.234,56"), numeroDe("1,234.56"), numeroDe("12%"), numeroDe("R$ 3,5"), numeroDe("1.000"), numeroDe("abc"), numeroDe("")]).toEqual([1234.56, 1234.56, 12, 3.5, 1000, null, null]);
    const r = resumirColunas(lerCsv(csv));
    expect(r[1]).toMatchObject({ tipo: "numero", preenchidos: 2, vazios: 1, minimo: 31, maximo: 45, media: 38, mediana: 38 });
    expect(r[3]).toMatchObject({ tipo: "numero", soma: 4034.5, mediana: 1234.5 });
    expect(r[2]).toMatchObject({ tipo: "texto", distintos: 2, maisComuns: [{ valor: "Fortaleza", vezes: 2 }, { valor: "Recife", vezes: 1 }] });
    const md = tabelaEmMarkdown("clientes", lerCsv(csv));
    expect(md).toContain("Tabela com 3 linhas e 4 colunas");
    expect(md).toContain("| Silva; Ana | 31 | Fortaleza | 1.234,50 |");
  });
});

describe("html e epub", () => {
  const html = '<html><head><title>Rim &amp; filtra&ccedil;&atilde;o</title><style>p{}</style></head><body><script>alert(1)</script><h1>O néfron</h1><p>Texto <b>forte</b> e <a href="https://exemplo.org/a">um link</a>.</p><ul><li>um</li><li>dois &#233;</li></ul></body></html>';
  it("html vira markdown sem script nem estilo", () => {
    const md = htmlParaMarkdown(html);
    expect(md).toContain("# O néfron");
    expect(md).toContain("Texto **forte** e [um link](https://exemplo.org/a).");
    expect(md).toContain("- dois é");
    expect(md).not.toContain("alert");
    expect(tituloDoHtml("<h1>Só <i>h1</i></h1>")).toBe("Só h1");
  });
  it("epub: a ordem de leitura vem do próprio livro", async () => {
    const opf = '<package><metadata><dc:title>Livro &amp; Tal</dc:title></metadata><manifest><item id="c2" href="texto/cap2.xhtml" media-type="application/xhtml+xml"/><item id="c1" href="texto/cap1.xhtml" media-type="application/xhtml+xml"/><item id="capa" href="capa.jpg" media-type="image/jpeg"/></manifest><spine><itemref idref="c1"/><itemref idref="c2"/><itemref idref="capa"/></spine></package>';
    expect(caminhoDoOpf('<container><rootfiles><rootfile full-path="OEBPS/livro.opf"/></rootfiles></container>')).toBe("OEBPS/livro.opf");
    expect(ordemDoEpub(opf, "OEBPS/livro.opf")).toEqual({ titulo: "Livro & Tal", arquivos: ["OEBPS/texto/cap1.xhtml", "OEBPS/texto/cap2.xhtml"] });
    expect(ehEpub({ name: "Livro.EPUB" })).toBe(true);
    const JSZip = (await import("jszip")).default;
    const z = new JSZip();
    z.file("META-INF/container.xml", '<container><rootfiles><rootfile full-path="OEBPS/livro.opf"/></rootfiles></container>');
    z.file("OEBPS/livro.opf", opf);
    z.file("OEBPS/texto/cap1.xhtml", "<html><body><h2>Um</h2><p>Primeiro capítulo.</p></body></html>");
    z.file("OEBPS/texto/cap2.xhtml", "<html><body><h2>Dois</h2><p>Segundo capítulo.</p></body></html>");
    const e = await epubParaMarkdown(await z.generateAsync({ type: "uint8array" }));
    expect(e).toMatchObject({ titulo: "Livro & Tal", capitulos: 2 });
    expect(e.markdown.indexOf("Primeiro capítulo.")).toBeLessThan(e.markdown.indexOf("Segundo capítulo."));
  });
  it("a porta: csv e html viram um .md; outros arquivos passam como estão", async () => {
    expect(ehFormatoNovo({ name: "dados.csv" }) && ehFormatoNovo({ name: "p.html" }) && ehFormatoNovo({ name: "l.epub" })).toBe(true);
    expect(ehFormatoNovo({ name: "a.pdf" })).toBe(false);
    const f = await normalizarArquivo(new File(["a,b\n1,2\n3,4\n"], "dados.csv", { type: "text/csv" }));
    expect([f.name, f.type]).toEqual(["dados.md", "text/markdown"]);
    expect(await f.text()).toContain("média 2");
    const pdf = new File(["x"], "a.pdf", { type: "application/pdf" });
    expect(await normalizarArquivo(pdf)).toBe(pdf);
    await expect(normalizarArquivo(new File(["<html><body></body></html>"], "v.html"))).rejects.toThrow("formato_vazio");
  });
});

describe("markdown para latex", () => {
  it("escapa o que o latex reserva e preserva fórmula, código, link e citação", () => {
    expect(escaparLatex("50% & R$_x")).toBe("50\\% \\& R\\$\\_x");
    expect(linhaLatex("A taxa $E=mc^2$ subiu 5% **muito** [1, 3] em `a_b` ([site](https://x.org/a#b)).")).toBe("A taxa $E=mc^2$ subiu 5\\% \\textbf{muito} \\cite{ref1,ref3} em \\texttt{a\\_b} (\\href{https://x.org/a\\#b}{site}).");
  });
  it("títulos, listas, tabela, bloco de fórmula e de código", () => {
    const md = "# Café e sono\n\n## Método\n\n- um\n- dois\n\n1. a\n2. b\n\n| x | y |\n|---|---|\n| 1 | 2% |\n\n$$\nE = mc^2\n$$\n\n```\na_b & c\n```\n\n> citado\n";
    const { corpo, titulo } = corpoLatex(md);
    expect(titulo).toBe("Café e sono");
    expect(corpo).toContain("\\section{Método}");
    expect(corpo).toContain("\\begin{itemize}\n  \\item um\n  \\item dois\n\\end{itemize}");
    expect(corpo).toContain("\\begin{enumerate}\n  \\item a");
    expect(corpo).toContain("\\textbf{x} & \\textbf{y} \\\\");
    expect(corpo).toContain("1 & 2\\% \\\\");
    expect(corpo).toContain("\\[\nE = mc^2\n\\]");
    expect(corpo).toContain("\\begin{verbatim}\na_b & c\n\\end{verbatim}");
    expect(corpo).toContain("\\begin{quote}\ncitado\n\\end{quote}");
    const tex = markdownParaLatex(md, { autor: "Ana", referencias: [{ n: 1, texto: "Silva, 2020. Sono & café." }] });
    expect(tex.startsWith("\\documentclass")).toBe(true);
    expect(tex).toContain("\\title{Café e sono}");
    expect(tex).toContain("\\bibitem{ref1} Silva, 2020. Sono \\& café.");
    expect(tex.trim().endsWith("\\end{document}")).toBe(true);
  });
});

describe("conversa em markdown e legendas do vídeo", () => {
  it("a conversa na ordem, com as fontes da resposta", () => {
    const md = conversaEmMarkdown("Café e sono", [{ role: "user", text: "por quê?" }, { role: "assistant", text: "Porque bloqueia a adenosina.", fontes: [{ titulo: "Artigo A", url: "https://x.org" }, { titulo: "Livro B" }] }, { role: "assistant", text: "  " }]);
    expect(md).toBe("# Café e sono\n\n## Você\n\npor quê?\n\n## Aura\n\nPorque bloqueia a adenosina.\n\nFontes:\n\n1. [Artigo A](https://x.org)\n2. Livro B\n");
    expect(nomeDoArquivo("Café & sono: revisão!")).toBe("cafe-sono-revisao.md");
    expect(nomeDoArquivo("", "tex")).toBe("conversa.tex");
  });
  it("srt, vtt e capítulos saem do roteiro e dos tempos", () => {
    const r = { titulo: "T", slides: [{ titulo: "Abertura", topicos: [], frases: [{ fala: "Olá a todos", legenda: "Olá", alvo: "a" }, { fala: "Vamos lá", legenda: "", alvo: "b" }] }, { titulo: "Fim", topicos: [], frases: [{ fala: "Tchau", legenda: "Tchau", alvo: "c" }] }] };
    const ds = deixas(r, [0, 2.5, 3661.25], 3665);
    expect(relogio(3661.25, ",")).toBe("01:01:01,250");
    expect(legendasSrt(ds)).toBe("1\n00:00:00,000 --> 00:00:02,500\nOlá\n\n2\n00:00:02,500 --> 01:01:01,250\nVamos lá\n\n3\n01:01:01,250 --> 01:01:05,000\nTchau\n");
    expect(legendasVtt(ds).startsWith("WEBVTT\n\n00:00:00.000 --> 00:00:02.500\nOlá\n")).toBe(true);
    expect(capitulos(r, [0, 2.5, 3661.25])).toEqual([{ em: 0, titulo: "Abertura" }, { em: 3661.25, titulo: "Fim" }]);
    expect(capitulosVtt(capitulos(r, [0, 2.5, 3661.25]), 3665)).toContain("01:01:01.250 --> 01:01:05.000\nFim");
  });
});
