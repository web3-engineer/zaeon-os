/**
 * MARKDOWN → LATEX (PURO): títulos, ênfase, listas, tabelas, código, citações em bloco, links, fórmulas ($…$ e $$…$$
 * passam como estão) e chamadas de citação [n] viram \cite{refN}. Devolve um .tex completo, que compila em qualquer
 * pdflatex/xelatex. Quem compila é o serviço de LaTeX da casa (services/latex, lib/docs/latexServico).
 */
const ESC: Record<string, string> = { "\\": "\\textbackslash{}", "&": "\\&", "%": "\\%", "#": "\\#", _: "\\_", "{": "\\{", "}": "\\}", "~": "\\textasciitilde{}", "^": "\\textasciicircum{}", $: "\\$" };
export const escaparLatex = (t: string): string => t.replace(/[\\&%#_{}~^$]/g, (c) => ESC[c]);

/** uma linha de texto corrido: guarda fórmulas e código, escapa o resto, depois aplica ênfase, links e citações */
export function linhaLatex(t: string): string {
  const guardados: string[] = [];
  const guarda = (s: string): string => { guardados.push(s); return `\u0000${guardados.length - 1}\u0000`; };
  let s = t.replace(/\$[^$\n]+\$/g, (m) => guarda(m)).replace(/`([^`]+)`/g, (_, c: string) => guarda(`\\texttt{${escaparLatex(c)}}`));
  s = s.replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, (_, x: string, u: string) => guarda(`\\href{${u.replace(/[%#]/g, "\\$&")}}{${escaparLatex(x)}}`));
  s = s.replace(/\[(\d+(?:\s*[,;]\s*\d+)*)\]/g, (_, ns: string) => guarda(`\\cite{${ns.split(/[,;]/).map((n) => `ref${n.trim()}`).join(",")}}`));
  s = escaparLatex(s).replace(/\*\*([^*]+)\*\*/g, "\\textbf{$1}").replace(/\*([^*]+)\*/g, "\\textit{$1}");
  return s.replace(/\u0000(\d+)\u0000/g, (_, i: string) => guardados[Number(i)]);
}
const NIVEL = ["section", "section", "section", "subsection", "subsubsection", "paragraph", "subparagraph"];
const ehSeparador = (l: string): boolean => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l);
const celulas = (l: string): string[] => l.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));

export function corpoLatex(md: string): { corpo: string; titulo: string } {
  const ls = md.replace(/\r/g, "").split("\n"), out: string[] = [];
  let titulo = "", lista: "itemize" | "enumerate" | null = null;
  const fechaLista = () => { if (lista) { out.push(`\\end{${lista}}`); lista = null; } };
  for (let i = 0; i < ls.length; i++) {
    const l = ls[i];
    const cerca = /^\s*(```|~~~)/.exec(l);
    if (cerca) { fechaLista(); const b: string[] = []; for (i++; i < ls.length && !ls[i].trimStart().startsWith(cerca[1]); i++) b.push(ls[i]); out.push("\\begin{verbatim}", ...b, "\\end{verbatim}"); continue; }
    if (/^\s*\$\$/.test(l)) { fechaLista(); const b = [l.replace(/^\s*\$\$/, "")]; if (!/\$\$\s*$/.test(b[0]) || !b[0].trim()) for (i++; i < ls.length; i++) { b.push(ls[i]); if (/\$\$\s*$/.test(ls[i])) break; } out.push("\\[", b.join("\n").replace(/\$\$\s*$/, "").trim(), "\\]"); continue; }
    const h = /^(#{1,6})\s+(.*\S)\s*#*\s*$/.exec(l);
    if (h) { fechaLista(); if (h[1].length === 1 && !titulo) { titulo = h[2]; continue; } out.push(`\\${NIVEL[h[1].length]}{${linhaLatex(h[2])}}`); continue; }
    if (l.includes("|") && ehSeparador(ls[i + 1] ?? "")) {
      fechaLista(); const cab = celulas(l), linhas: string[][] = [];
      for (i += 2; i < ls.length && ls[i].includes("|") && ls[i].trim(); i++) linhas.push(celulas(ls[i]));
      i--;
      out.push("\\begin{table}[h]\\centering", `\\begin{tabular}{${cab.map(() => "l").join("")}}`, "\\hline", `${cab.map((c) => `\\textbf{${linhaLatex(c)}}`).join(" & ")} \\\\`, "\\hline", ...linhas.map((r) => `${cab.map((_, k) => linhaLatex(r[k] ?? "")).join(" & ")} \\\\`), "\\hline", "\\end{tabular}", "\\end{table}");
      continue;
    }
    const item = /^\s*([-*+]|\d+[.)])\s+(.*)$/.exec(l);
    if (item) { const tipo = /\d/.test(item[1]) ? "enumerate" : "itemize"; if (lista !== tipo) { fechaLista(); out.push(`\\begin{${tipo}}`); lista = tipo; } out.push(`  \\item ${linhaLatex(item[2])}`); continue; }
    if (/^\s*>\s?/.test(l)) { fechaLista(); const b: string[] = []; for (; i < ls.length && /^\s*>\s?/.test(ls[i]); i++) b.push(linhaLatex(ls[i].replace(/^\s*>\s?/, ""))); i--; out.push("\\begin{quote}", b.join("\n"), "\\end{quote}"); continue; }
    if (!l.trim()) { fechaLista(); out.push(""); continue; }
    fechaLista(); out.push(linhaLatex(l));
  }
  fechaLista();
  return { corpo: out.join("\n").replace(/\n{3,}/g, "\n\n").trim(), titulo };
}
export type Referencia = { n: number; texto: string };
export function markdownParaLatex(md: string, o: { titulo?: string; autor?: string; referencias?: Referencia[] } = {}): string {
  const { corpo, titulo } = corpoLatex(md);
  const t = o.titulo || titulo;
  const refs = o.referencias?.length ? ["", `\\begin{thebibliography}{${o.referencias.length}}`, ...o.referencias.map((r) => `\\bibitem{ref${r.n}} ${linhaLatex(r.texto)}`), "\\end{thebibliography}"] : [];
  return ["\\documentclass[12pt,a4paper]{article}", "\\usepackage[utf8]{inputenc}", "\\usepackage[T1]{fontenc}", "\\usepackage[brazil]{babel}", "\\usepackage{amsmath,amssymb}", "\\usepackage{hyperref}", "",
    ...(t ? [`\\title{${linhaLatex(t)}}`, `\\author{${linhaLatex(o.autor ?? "")}}`, "\\date{}", ""] : []), "\\begin{document}", ...(t ? ["\\maketitle", ""] : []), corpo, ...refs, "", "\\end{document}", ""].join("\n");
}
