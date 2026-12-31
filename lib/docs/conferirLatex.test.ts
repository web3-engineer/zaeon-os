import { describe, expect, it } from "vitest";
import { conferirLatex, lerBibtex, semComentarios } from "./conferirLatex";

const textos = (tex: string, bib = "") => conferirLatex(tex, bib).achados.map((a) => `${a.onde}:${a.linha}:${a.grave ? "G" : "a"}:${a.texto}`);
const BOM = ["\\documentclass{article}", "\\begin{document}", "\\section{Intro}\\label{sec:intro}", "Veja a Seção~\\ref{sec:intro} e \\cite{silva2020}. Custa 5\\% e R\\$ 3.", "\\begin{equation}\\label{eq:um} E = mc^2 \\end{equation}", "Por~\\eqref{eq:um}, $a_1 + b$ e \\[ x^2 \\].", "\\end{document}"].join("\n");
const BIB = "@article{silva2020,\n  author = {Silva, Ana},\n  title = {Um {T}ítulo},\n  journal = \"Revista\",\n  year = 2020\n}\n";
describe("conferência de LaTeX", () => {
  it("documento certo não tem achado, e as contagens batem", () => {
    const r = conferirLatex(BOM, BIB);
    expect(r.achados).toEqual([]); expect(r.contagem).toEqual({ ambientes: 2, rotulos: 2, referencias: 2, citacoes: 1, entradas: 1 });
  });
  it("chave sem par, \\begin sem \\end, \\end sem \\begin e ambientes cruzados, com a linha", () => {
    expect(textos("a {b\nc")).toEqual(["tex:1:G:A chave { aberta nesta linha não fecha."]);
    expect(textos("a\nb } c")).toEqual(["tex:2:G:Há uma chave } fechando sem uma { aberta antes."]);
    expect(textos("\\begin{itemize}\n\\item x")).toEqual(["tex:1:G:\\begin{itemize} não tem \\end{itemize}."]);
    expect(textos("x\n\\end{table}")).toEqual(["tex:2:G:\\end{table} não tem um \\begin{table} antes."]);
    expect(textos("\\begin{figure}\n\\begin{center}\n\\end{figure}")).toEqual(["tex:2:G:\\begin{center} não foi fechado antes do \\end{figure} da linha 3."]);
  });
  it("fórmulas: $ que não fecha no parágrafo, \\[ sem \\], e o que é escapado ou comentado não conta", () => {
    expect(textos("o valor $x + 1 é\n\noutro parágrafo")).toEqual(["tex:1:G:A fórmula aberta com $ nesta linha não fecha no mesmo parágrafo."]);
    expect(textos("\\[ a + b")).toEqual(["tex:1:G:A fórmula aberta com \\[ nesta linha não fecha."]);
    expect(textos("a \\] b")[0]).toMatch(/\\\] não tem o \\\[ correspondente/);
    expect(textos("custa R\\$ 5 e 10\\% % comentário com { e $\n\\{ solta \\}\nquebra \\\\[2pt] aqui\n$$ a $$ e $b$")).toEqual([]);
    expect(textos("\\begin{verbatim}\n{ $ \\begin{x}\n\\end{verbatim}\nok")).toEqual([]);
    expect(semComentarios("a % b\nc \\% d % e")).toBe("a \nc \\% d ");
  });
  it("rótulo repetido, referência sem rótulo, rótulo de figura nunca citado e esqueleto incompleto", () => {
    expect(textos("\\label{a}\n\\label{a}\n\\ref{a}")[0]).toBe('tex:2:G:O rótulo "a" já foi usado na linha 1; cada \\label precisa de um nome só seu.');
    expect(textos("veja \\ref{fig:x} e \\cref{a, b}").map((t) => /"([^"]+)" aponta para um rótulo que não existe; no PDF sairia "\?\?"/.exec(t)?.[1])).toEqual(["fig:x", "a", "b"]);
    expect(textos("\\label{fig:sozinha}\n\\label{qualquer}")).toEqual(['tex:1:a:O rótulo "fig:sozinha" não é citado em nenhum lugar do texto.']);
    expect(textos("\\documentclass{article}\nolá")).toEqual(["tex:1:G:Há \\documentclass mas falta \\begin{document}."]);
    expect(textos("\\begin{document}\nolá\n\\end{document}")).toEqual(["tex:1:G:Há \\begin{document} mas falta \\documentclass no começo."]);
  });
  it("citações contra a bibliografia: falta entrada, entrada não citada, \\nocite{*} e \\bibitem", () => {
    expect(textos("\\cite{silva2020,souza1999}", BIB)).toEqual(['tex:1:G:A citação "souza1999" não tem entrada na bibliografia; no PDF sairia "[?]".']);
    expect(textos("\\citep[p.~3]{outra}", BIB + "@misc{outra, title={X}}")).toEqual(['bib:1:a:"silva2020" está na bibliografia e não é citada no texto.']);
    expect(textos("\\cite{outra}\\nocite{*}", BIB + "@misc{outra, title={X}}")).toEqual([]);
    expect(textos("\\cite{a} \\cite{b}\n\\bibitem{a} Fulano.")).toEqual(['tex:1:G:A citação "b" não tem \\bibitem correspondente.']);
    expect(textos("\\cite{qualquer}")).toEqual([]);
  });
});
describe("conferência de BibTeX", () => {
  it("lê chaves, aspas, número solto, concatenação e ignora @comment e @string", () => {
    const { entradas, achados } = lerBibtex('@string{rev = "Revista"}\n@comment{qualquer coisa}\n@Book{k1,\n title = "A" # " B",\n author={Um {N}ome},\n year=1999,\n publisher = rev\n}\n@misc(k2, title = {T})');
    expect(achados).toEqual([]); expect(entradas.map((e) => [e.tipo, e.chave, e.linha])).toEqual([["book", "k1", 3], ["misc", "k2", 9]]);
    expect(entradas[0].inteira).toBe(true); expect(entradas[0].campos).toEqual({ title: "A B", author: "Um {N}ome", year: "1999", publisher: "rev" });
  });
  it("chave repetida, campo obrigatório faltando, ano estranho, campo dobrado e entrada que não fecha", () => {
    const t = textos("\\nocite{*}", "@article{a, author={X}, title={T}, year={2020a}}\n@book{A, title={T}, title={U}, publisher={P}, year=2001}\n@misc{, title={Z}}");
    expect(t).toEqual(['bib:1:a:"a" (@article) está sem periódico.', 'bib:1:a:O ano de "a" está escrito "2020a"; o esperado são quatro algarismos.', 'bib:2:G:A chave "A" já está na linha 1; chaves repetidas quebram a bibliografia.', 'bib:2:a:"A" tem o campo "title" duas vezes; vale só um.', 'bib:2:a:"A" (@book) está sem autor.', "bib:3:G:A entrada @misc não tem chave (o nome usado no \\cite)."]);
    expect(textos("x", "@article{b,\n title = {sem fim")).toEqual(['bib:2:G:O campo "title" de "b" abre e não fecha.']);
    expect(textos("x", "@article{c, isto não é campo }")).toEqual(['bib:1:G:A entrada "c" tem um trecho que não é "campo = valor" perto da linha 1.']);
    expect(textos("x", "@article{d, author = {A}")).toEqual(['bib:1:G:A entrada "d" que começa aqui não fecha.']);
  });
  it("entradas vazias ou estranhas não quebram", () => {
    expect(conferirLatex("", "").achados).toEqual([]); expect(conferirLatex(undefined as never, null as never).achados).toEqual([]);
    expect(lerBibtex("texto solto com @ e mail@exemplo.com").entradas).toEqual([]);
    expect(conferirLatex("}".repeat(500)).achados.length).toBe(200);
  });
});
