/** PÔSTER científico em LaTeX (A0 em pé, colunas), a partir de um Markdown com seções. Puro: devolve o texto .tex, sem compilar.
 *  Cada seção "##" vira um bloco; o texto de cada uma é encurtado em parágrafos inteiros, porque pôster se lê de longe. */
import { corpoLatex, escaparLatex } from "./mdParaLatex";

export type Bloco = { titulo: string; md: string };

/** as seções de 2º nível com o texto cortado em parágrafos inteiros (subtítulos e perguntas de dentro ficam de fora do corte) */
export function blocosDoPoster(md: string, o: { letrasPorBloco?: number; blocos?: number } = {}): Bloco[] {
  const teto = o.letrasPorBloco ?? 700, max = o.blocos ?? 9, out: Bloco[] = [];
  let atual: { titulo: string; linhas: string[] } | null = null;
  for (const l of md.split("\n")) {
    const m = /^##\s+(.+)$/.exec(l);
    if (m) { atual = { titulo: m[1].trim(), linhas: [] }; out.push({ titulo: atual.titulo, md: "" }); (out[out.length - 1] as Bloco & { _l?: string[] })._l = atual.linhas; }
    else if (atual && !/^#\s/.test(l)) atual.linhas.push(l);
  }
  return out.slice(0, max).map((b) => {
    const pars = ((b as Bloco & { _l?: string[] })._l ?? []).join("\n").split(/\n{2,}/).map((p) => p.trim()).filter((p) => p && !/^#{3,}\s/.test(p) && !/^\*\*Pergunta:\*\*/.test(p) && !/^- \[[ x]\]/.test(p));
    const fica: string[] = []; let n = 0;
    for (const p of pars) { if (fica.length && n + p.length > teto) break; fica.push(fica.length || p.length <= teto ? p : `${p.slice(0, teto).replace(/\s+\S*$/, "")}…`); n += p.length; }
    return { titulo: b.titulo, md: fica.join("\n\n") };
  }).filter((b) => b.md);
}

export function posterLatex(md: string, o: { titulo?: string; autor?: string; colunas?: number; letrasPorBloco?: number } = {}): string {
  const titulo = o.titulo ?? (/^#\s+(.+)$/m.exec(md)?.[1].trim() || "Pôster");
  const colunas = Math.min(4, Math.max(2, Math.round(o.colunas ?? 3)));
  const blocos = blocosDoPoster(md, { letrasPorBloco: o.letrasPorBloco });
  return [
    "% Pôster A0 em pé. Compile com pdflatex ou xelatex (pacotes comuns: geometry, multicol, xcolor).",
    "\\documentclass[25pt]{extarticle}",
    "\\usepackage[utf8]{inputenc}", "\\usepackage[T1]{fontenc}", "\\usepackage[brazil]{babel}",
    "\\usepackage[a0paper,portrait,margin=4cm]{geometry}",
    "\\usepackage{multicol,xcolor,amsmath,amssymb,graphicx,hyperref}",
    "\\setlength{\\columnsep}{3cm}", "\\setlength{\\parindent}{0pt}", "\\setlength{\\parskip}{0.6em}", "\\pagestyle{empty}",
    "\\newcommand{\\bloco}[1]{\\vspace{1.2em}{\\Huge\\bfseries #1\\par}\\vspace{0.2em}\\hrule height 3pt\\vspace{0.8em}}",
    "\\begin{document}",
    `{\\fontsize{110}{125}\\selectfont\\bfseries ${escaparLatex(titulo)}\\par}`,
    ...(o.autor ? [`\\vspace{1cm}{\\Huge ${escaparLatex(o.autor)}\\par}`] : []),
    "\\vspace{2cm}",
    `\\begin{multicols}{${colunas}}`,
    ...blocos.flatMap((b) => [`\\bloco{${escaparLatex(b.titulo)}}`, corpoLatex(b.md).corpo.trim(), ""]),
    "\\end{multicols}",
    "\\end{document}", "",
  ].join("\n");
}
