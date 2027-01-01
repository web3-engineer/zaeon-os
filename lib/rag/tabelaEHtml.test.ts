import { describe, expect, it } from "vitest";
import { blocosDeTexto, tituloDeTexto } from "./textoArquivo";
import { csvParaMarkdown, ehArquivoCsv, ehArquivoHtml, htmlParaMarkdown, lerCsv, semEntidades, semExtensaoDeTabelaOuHtml, separadorDe, tituloDoHtml } from "./tabelaEHtml";

describe("planilha em texto e página salva viram texto da base", () => {
  it("página malformada e enorme não trava o servidor: aberturas sem fecho custam tempo linear", () => {
    const n = 150_000, t0 = Date.now();
    for (const ruim of ["<nav>x", "<h1>x", "<!-- x", "<script>x", "<<<<", "<button a=1 ", "&aaaa", "<h2>a<h1>b"]) htmlParaMarkdown(`<p>ok</p>${ruim.repeat(n)}`);
    expect(htmlParaMarkdown(`<p>ok</p>${"<h3>t</h3><nav>m</nav>".repeat(50_000)}<p>fim</p>`).endsWith("### t\n\nfim\n")).toBe(true);
    expect(Date.now() - t0).toBeLessThan(4000);
  });
  it("reconhece pelo tipo ou pela extensão, e tira a extensão do nome", () => {
    expect(ehArquivoCsv({ name: "Notas.CSV" })).toBe(true); expect(ehArquivoCsv({ name: "x", type: "text/csv; charset=utf-8" })).toBe(true); expect(ehArquivoCsv({ name: "a.tsv" })).toBe(true); expect(ehArquivoCsv({ name: "a.txt", type: "text/plain" })).toBe(false);
    expect(ehArquivoHtml({ name: "pagina.htm" })).toBe(true); expect(ehArquivoHtml({ name: "x", type: "text/html" })).toBe(true); expect(ehArquivoHtml({ name: "a.csv" })).toBe(false);
    expect(semExtensaoDeTabelaOuHtml("Notas 2026.csv")).toBe("Notas 2026"); expect(semExtensaoDeTabelaOuHtml("p.HTML")).toBe("p"); expect(semExtensaoDeTabelaOuHtml("a.pdf")).toBe("a.pdf");
  });
  it("lê CSV com aspas, separador dentro de aspas, aspas dobradas e quebra de linha no valor", () => {
    expect(separadorDe("a;b;c\n1,5;2;3")).toBe(";"); expect(separadorDe('"x,y",b\n')).toBe(","); expect(separadorDe("a\tb\n")).toBe("\t"); expect(separadorDe("sozinho")).toBe(",");
    expect(lerCsv('nome,obs\r\n"Silva, Ana","disse ""oi""\nna 2ª linha"\r\n\r\nBia,\n').linhas).toEqual([["nome", "obs"], ["Silva, Ana", 'disse "oi"\nna 2ª linha'], ["Bia", ""]]);
    expect(lerCsv("a,b\n1,2\n3,4\n5,6", ",", 2)).toEqual({ linhas: [["a", "b"], ["1", "2"]], cortado: true });
  });
  it("cada linha do CSV vira uma frase com o nome da coluna, e o título vira o título do documento", () => {
    const md = csvParaMarkdown("aluno;nota;obs\nAna;9,5;\nBruno;7;faltou # 1 prova\n", "Notas da turma");
    expect(md).toBe("# Notas da turma\n\nTabela com 2 linhas e 3 colunas: aluno, nota, obs.\n\nLinha 1. aluno: Ana; nota: 9,5\nLinha 2. aluno: Bruno; nota: 7; obs: faltou # 1 prova\n");
    expect(tituloDeTexto("notas.csv", md)).toBe("Notas da turma"); expect(blocosDeTexto(md, "Notas da turma").map((b) => b.type)).toEqual(["heading", "paragraph", "paragraph"]);
    expect(csvParaMarkdown("", "x")).toBe(""); expect(csvParaMarkdown(",b\n1,2", "")).toBe("# Tabela\n\nTabela com 1 linha e 2 colunas: coluna 1, b.\n\nLinha 1. coluna 1: 1; b: 2\n");
    const grande = csvParaMarkdown("n\n" + Array.from({ length: 5003 }, (_, i) => i).join("\n"), "g"); expect(grande).toContain("Tabela com 5000 linhas e 1 coluna: n."); expect(grande).toContain("Linha 5000. n: 4999"); expect(grande).not.toContain("Linha 5001."); expect(grande.endsWith("Só as primeiras 5000 linhas da tabela foram lidas.\n")).toBe(true);
    expect(grande.split("\n\n").length).toBe(2 + 250 + 1); // título, resumo+…: blocos de 20 linhas, para o corte em trechos funcionar
  });
  it("da página salva ficam o texto e os títulos; script, estilo e menu saem", () => {
    const html = `<!doctype html><html><head><title>Fotoss&iacute;ntese &amp; luz</title><style>p{color:red}</style><script>alert("x")</script></head><body>
      <nav><a href="/">In&#237;cio</a></nav><!-- <h1>escondido</h1> --><h1 class="t">A <em>fotossíntese</em></h1><p>Usa luz&nbsp;e CO<sub>2</sub>.<br>Libera O&#x32;.</p>
      <h2>Etapas</h2><ul><li>Fase clara</li><li>Ciclo de <b>Calvin</b></li></ul><table><tr><th>fase</th><th>onde</th></tr><tr><td>clara</td><td>tilacoide</td></tr></table>
      <p># não é título</p><script>document.write("<h1>injetado</h1>")</script><div onclick="x()">fim</div></body></html>`;
    expect(tituloDoHtml(html)).toBe("Fotossíntese & luz");
    const md = htmlParaMarkdown(html);
    expect(md).toBe("# Fotossíntese & luz\n\n# A fotossíntese\n\nUsa luz e CO 2 .\nLibera O2.\n\n## Etapas\n\n- Fase clara\n- Ciclo de Calvin\n\nfase | onde\n\nclara | tilacoide\n\n\\# não é título\n\nfim\n");
    for (const ruim of ["alert", "color:red", "Início", "escondido", "injetado", "onclick", "<"]) expect(md).not.toContain(ruim);
    expect(blocosDeTexto(md, tituloDeTexto("p.html", md)).filter((b) => b.type === "heading").map((b) => `${b.level}:${b.text}`)).toEqual(["1:Fotossíntese & luz", "1:A fotossíntese", "2:Etapas"]);
    expect(htmlParaMarkdown("<html><head><title>T</title></head><body><h1>T</h1><p>a</p></body></html>")).toBe("# T\n\na\n"); // o título não entra duas vezes
    expect(htmlParaMarkdown("<head><title>T</title><body><p>sem fechar o head</p>")).toBe("# T\n\nsem fechar o head\n"); expect(htmlParaMarkdown("<p>antes</p><nav>menu sem fecho<p>depois</p>")).toBe("antes\n\nmenu sem fecho\n\ndepois\n"); expect(htmlParaMarkdown("<p>a</p><style>x{}")).toBe("a\n");
    expect(htmlParaMarkdown("<script>só código")).toBe(""); expect(htmlParaMarkdown("")).toBe(""); expect(semEntidades("&#0;&#xD800;&#99999999;&lt;b&gt;")).toBe("   <b>"); expect(semEntidades("&Aacute;gua, a&ccedil;&atilde;o, &Ccedil;, 25&deg;, 1&ordm;, &naoexiste;")).toBe("Água, ação, Ç, 25°, 1º, &naoexiste;");
  });
});
