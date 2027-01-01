/**
 * NOTA DAS FONTES DE UM TEXTO (PURO): cada referência da lista ganha uma nota de 0 a 10, somando três partes que
 * ficam à mostra: o TIPO da fonte (até 5), sinais de AUTORIDADE (até 3) e a CENTRALIDADE (até 2: quanto o texto se
 * apoia nela, pelas chamadas [n]). É leitura de formato, sem rede: não consulta base nenhuma, não sabe o fator de
 * impacto nem se o artigo foi retratado. Serve para achar a fonte fraca que sustenta muito e a fonte que ninguém cita.
 */
export type TipoDeFonte = "artigo" | "livro" | "oficial" | "preprint" | "tese" | "site" | "enciclopedia" | "informal" | "indefinido";
export type FonteComNota = { n: number; texto: string; tipo: TipoDeFonte; nota: number; citacoes: number; partes: { tipo: number; autoridade: number; centralidade: number }; sinais: string[] };
export type NotaDasFontes = { fontes: FonteComNota[]; media: number; fracasMuitoUsadas: number[]; nuncaCitadas: number[]; semFonte: number[] };

export const NOME_DO_TIPO: Record<TipoDeFonte, string> = { artigo: "artigo de periódico", livro: "livro", oficial: "documento oficial ou norma", preprint: "preprint", tese: "tese ou dissertação", site: "página da web", enciclopedia: "enciclopédia aberta", informal: "blog, vídeo ou rede social", indefinido: "tipo não identificado" };
const PONTOS: Record<TipoDeFonte, number> = { artigo: 5, livro: 4, oficial: 4, preprint: 3, tese: 3, site: 2, indefinido: 2, enciclopedia: 1, informal: 1 };
const DOI = /\b10\.\d{4,9}\/\S+/, URL_ = /https?:\/\/\S+|\bwww\.\S+/i;
const REGRAS: [TipoDeFonte, RegExp][] = [
  ["enciclopedia", /wikipedia|wikip[eé]dia|britannica\.com/i],
  ["informal", /\b(?:blog|medium\.com|substack|youtube|youtu\.be|reddit|twitter\.com|x\.com|instagram|tiktok|facebook|linkedin\.com|quora)\b/i],
  ["preprint", /arxiv|biorxiv|medrxiv|ssrn|preprint|pr[eé]-print|osf\.io|research square|zenodo/i],
  ["tese", /\b(?:tese|disserta[cç][aã]o|thesis|dissertation|trabalho de conclus[aã]o|monografia)\b/i],
  ["oficial", /\.gov\b|\.gov\.br|\.mil\b|who\.int|europa\.eu|un\.org|\bibge\b|\babnt\b|\bnbr\s?\d|\biso\s?\d|\blei n[ºo°.]|\bdecreto\b|\bresolu[cç][aã]o\b|\bportaria\b|minist[eé]rio|di[aá]rio oficial/i],
  ["artigo", /\bv(?:ol)?\.\s?\d+|\bn\.\s?\d+|\bpp?\.\s?\d+\s?[-–]\s?\d+|\b\d+\s?\(\d+\)\s?[:,]\s?\d+|\bjournal\b|\brevista\b|\bproceedings\b|\banais\b|\btransactions\b|\bissn\b/i],
  ["livro", /\bisbn\b|\beditora\b|\bed\.\s|\bedi[cç][aã]o\b|\bpress\b|\bpublishers?\b|\bspringer\b|\bwiley\b|\belsevier\b|\bbookman\b|\bcompanhia das letras\b/i],
];
export function tipoDaFonte(texto: string): TipoDeFonte {
  for (const [t, re] of REGRAS) if (re.test(texto)) return t;
  if (DOI.test(texto)) return "artigo";
  return URL_.test(texto) ? "site" : "indefinido";
}
/** A lista de referências, uma por linha (linha que continua a anterior: comece com espaço). O número vem de "[3]", "3." ou da ordem. */
export function lerLista(lista: string): { n: number; texto: string }[] {
  const out: { n: number; texto: string }[] = [];
  for (const crua of String(lista ?? "").replace(/\r\n?/g, "\n").split("\n")) {
    if (!crua.trim()) continue;
    if (/^\s/.test(crua) && out.length) { out[out.length - 1].texto += ` ${crua.trim()}`; continue; }
    const m = crua.match(/^\s*(?:\[(\d{1,3})\]|(\d{1,3})[.)])\s*(.+)$/), n = m ? Number(m[1] ?? m[2]) : (out.length ? out[out.length - 1].n + 1 : 1);
    out.push({ n, texto: (m ? m[3] : crua).trim().slice(0, 600) });
  }
  return out.slice(0, 300);
}
/** Quantas vezes cada número é chamado no texto: [3], [1, 4], [2-5] e [2–5]. */
export function contarChamadas(texto: string): Map<number, number> {
  const c = new Map<number, number>();
  for (const m of String(texto ?? "").matchAll(/\[(\d{1,3}(?:\s*[-–,;]\s*\d{1,3})*)\]/g)) for (const parte of m[1].split(/[,;]/)) {
    const f = parte.split(/[-–]/).map((x) => Number(x.trim())), a = f[0], b = f[1] ?? a;
    if (b >= a && b - a < 50) for (let k = a; k <= b; k++) c.set(k, (c.get(k) ?? 0) + 1);
  }
  return c;
}
export function notaDasFontes(texto: string, lista: string): NotaDasFontes {
  const chamadas = contarChamadas(texto), lidas = lerLista(lista), temTexto = !!String(texto ?? "").trim();
  const fontes = lidas.map(({ n, texto: t }): FonteComNota => {
    const tipo = tipoDaFonte(t), sinais: string[] = [];
    if (DOI.test(t) || /\bisbn\b/i.test(t)) sinais.push(DOI.test(t) ? "tem DOI" : "tem ISBN");
    if (/\b(?:19|20)\d{2}\b/.test(t)) sinais.push("tem ano");
    if (/\.edu\b|\.edu\.br|\.ac\.[a-z]{2}\b|\.gov\b|\.gov\.br|universi(?:ty|dade)|\bnature\b|\bscience\b|\blancet\b|\bieee\b|\bacm\b|\bspringer\b|\belsevier\b|\bwiley\b|\bscielo\b|\boxford\b|\bcambridge\b|\bmit press\b/i.test(t)) sinais.push("instituição ou editora conhecida");
    const citacoes = chamadas.get(n) ?? 0, partes = { tipo: PONTOS[tipo], autoridade: sinais.length, centralidade: citacoes >= 3 ? 2 : citacoes ? 1 : 0 };
    return { n, texto: t, tipo, citacoes, partes, sinais, nota: partes.tipo + partes.autoridade + partes.centralidade };
  });
  const numeros = new Set(fontes.map((f) => f.n));
  return {
    fontes, media: fontes.length ? Math.round((fontes.reduce((s, f) => s + f.nota, 0) / fontes.length) * 10) / 10 : 0,
    fracasMuitoUsadas: fontes.filter((f) => f.partes.tipo + f.partes.autoridade <= 3 && f.citacoes >= 3).map((f) => f.n),
    nuncaCitadas: temTexto ? fontes.filter((f) => !f.citacoes).map((f) => f.n) : [],
    semFonte: [...chamadas.keys()].filter((k) => !numeros.has(k)).sort((a, b) => a - b),
  };
}
const pl = (n: number, um: string, mais: string) => `${n} ${n === 1 ? um : mais}`;
export function resumoDasFontes(r: NotaDasFontes): string {
  const p = [`${pl(r.fontes.length, "fonte", "fontes")}, nota média ${String(r.media).replace(".", ",")} de 10`];
  if (r.fracasMuitoUsadas.length) p.push(`${pl(r.fracasMuitoUsadas.length, "fonte fraca sustenta", "fontes fracas sustentam")} muito do texto`);
  if (r.nuncaCitadas.length) p.push(`${pl(r.nuncaCitadas.length, "nunca é citada", "nunca são citadas")}`);
  if (r.semFonte.length) p.push(`${pl(r.semFonte.length, "chamada aponta", "chamadas apontam")} para número que não está na lista`);
  return `${p.join("; ")}.`;
}
export function fontesEmMarkdown(r: NotaDasFontes): string {
  const l = ["# Nota das fontes", "", resumoDasFontes(r), "", "| Nº | Nota | Tipo | Citada | Sinais | Fonte |", "|---|---|---|---|---|---|"];
  for (const f of [...r.fontes].sort((a, b) => a.nota - b.nota || a.n - b.n)) l.push(`| ${f.n} | ${f.nota} | ${NOME_DO_TIPO[f.tipo]} | ${f.citacoes}× | ${f.sinais.join(", ") || "nenhum"} | ${f.texto.replace(/\|/g, "/").slice(0, 160)} |`);
  if (r.semFonte.length) l.push("", `Chamadas sem fonte na lista: ${r.semFonte.map((n) => `[${n}]`).join(", ")}.`);
  return `${l.join("\n")}\n`;
}
