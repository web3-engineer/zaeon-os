/**
 * lib/scholar/importarReferencias.ts — TRAZER AS REFERÊNCIAS DE UM GERENCIADOR (PURO).
 * Zotero, Mendeley, EndNote e JabRef exportam a biblioteca em BibTeX (.bib) ou RIS (.ris). Aqui o arquivo exportado
 * vira a lista de referências da Zaeon, já em ABNT, sem conta nem conexão com o serviço da pessoa: ela exporta lá e
 * escolhe o arquivo aqui. Lê só o que está escrito: não consulta base nenhuma, não completa dado que falta e não
 * confere se a obra existe. Entrada sem título é ignorada e contada.
 */
import { formatAbntReference } from "@/lib/scholar/abnt";
import type { Paper } from "@/lib/scholar/types";
import type { SavedCitation } from "@/lib/useSavedCitations";

export const MAX_ARQUIVO_DE_REFERENCIAS = 2_000_000, MAX_REFERENCIAS = 1000;
export type Formato = "bibtex" | "ris";
export type Referencia = { titulo: string; autores: string[]; ano?: number; veiculo?: string; doi?: string; url?: string };
export type Leitura = { formato: Formato | null; refs: Referencia[]; ignoradas: number; cortado: boolean };

const ACENTO: Record<string, Record<string, string>> = {
  "'": { a: "á", e: "é", i: "í", o: "ó", u: "ú", A: "Á", E: "É", I: "Í", O: "Ó", U: "Ú", c: "ć", n: "ń" }, "`": { a: "à", e: "è", i: "ì", o: "ò", u: "ù", A: "À", E: "È" },
  "^": { a: "â", e: "ê", i: "î", o: "ô", u: "û", A: "Â", E: "Ê", O: "Ô" }, "~": { a: "ã", o: "õ", n: "ñ", A: "Ã", O: "Õ", N: "Ñ" }, '"': { a: "ä", e: "ë", i: "ï", o: "ö", u: "ü", A: "Ä", O: "Ö", U: "Ü" },
};
/** tira a marcação do LaTeX de um campo do BibTeX: acentos escritos por comando, chaves e espaço sobrando */
export function semLatex(v: string): string {
  return v.replace(/\{?\\(['`^~"])\s*\{?\\?([A-Za-z])\}?\}?/g, (m, a: string, l: string) => ACENTO[a]?.[l] ?? l)
    .replace(/\{?\\c\s*\{?([cC])\}?\}?/g, (_m, l: string) => (l === "c" ? "ç" : "Ç")).replace(/\\([&%$#_])/g, "$1").replace(/\\[a-zA-Z]+\s*/g, "").replace(/[{}]/g, "").replace(/\s+/g, " ").trim();
}
const limpo = (v: string, max = 400) => v.replace(/[\u0000-\u0008\u000b-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
/** "Sobrenome, Nome" vira "Nome Sobrenome"; o resto fica como veio */
export const nomeDireto = (a: string): string => { const m = /^([^,]+),\s*(.+)$/.exec(a.trim()); return limpo(m ? `${m[2]} ${m[1]}` : a, 120); };
const doiLimpo = (v: string): string | undefined => { const m = /10\.\d{4,9}\/[^\s"<>]+/.exec(v); return m ? m[0].replace(/[.,;]+$/, "") : undefined; };
const urlSegura = (v: string): string | undefined => { try { const u = new URL(v.trim()); return (u.protocol === "https:" || u.protocol === "http:") && !u.username && !u.password ? u.toString() : undefined; } catch { return undefined; } };
const anoDe = (v: string): number | undefined => { const m = /\b(1[5-9]\d\d|20\d\d)\b/.exec(v); return m ? Number(m[1]) : undefined; };

/** os campos de uma entrada do BibTeX: valor entre chaves (com chaves dentro), entre aspas ou solto */
function camposDoBib(corpo: string): Record<string, string> {
  const campos: Record<string, string> = {}; let i = 0;
  while (i < corpo.length) {
    const m = /\s*,?\s*([A-Za-z][\w-]*)\s*=\s*/y; m.lastIndex = i; const r = m.exec(corpo);
    if (!r) { i++; continue; }
    i = m.lastIndex; let valor = "";
    if (corpo[i] === "{") { let prof = 0, j = i; for (; j < corpo.length; j++) { if (corpo[j] === "{") prof++; else if (corpo[j] === "}" && --prof === 0) break; } valor = corpo.slice(i + 1, j); i = j + 1; }
    else if (corpo[i] === '"') { const j = corpo.indexOf('"', i + 1); valor = corpo.slice(i + 1, j < 0 ? corpo.length : j); i = j < 0 ? corpo.length : j + 1; }
    else { const j = corpo.slice(i).search(/[,\n]/); valor = j < 0 ? corpo.slice(i) : corpo.slice(i, i + j); i = j < 0 ? corpo.length : i + j; }
    campos[r[1].toLowerCase()] = valor;
  }
  return campos;
}
function lerBibtex(t: string): { refs: Referencia[]; ignoradas: number } {
  const refs: Referencia[] = []; let ignoradas = 0;
  for (const m of t.matchAll(/@([A-Za-z]+)\s*\{/g)) {
    if (/^(comment|string|preamble)$/i.test(m[1])) continue;
    let prof = 1, j = m.index! + m[0].length; const ini = j;
    for (; j < t.length && prof > 0; j++) { if (t[j] === "{") prof++; else if (t[j] === "}") prof--; }
    const c = camposDoBib(t.slice(ini, j - 1).replace(/^[^,]*,/, "")), titulo = limpo(semLatex(c.title ?? ""));
    if (!titulo) { ignoradas++; continue; }
    refs.push({ titulo, autores: semLatex(c.author ?? c.editor ?? "").split(/\s+and\s+/i).map(nomeDireto).filter(Boolean).slice(0, 40), ano: anoDe(c.year ?? c.date ?? ""), veiculo: limpo(semLatex(c.journal ?? c.journaltitle ?? c.booktitle ?? c.publisher ?? ""), 200) || undefined, doi: doiLimpo(c.doi ?? c.url ?? ""), url: urlSegura(semLatex(c.url ?? "")) });
  }
  return { refs, ignoradas };
}
function lerRis(t: string): { refs: Referencia[]; ignoradas: number } {
  const refs: Referencia[] = []; let ignoradas = 0, atual: Record<string, string[]> | null = null;
  const fechar = () => {
    if (!atual) return;
    const um = (...ks: string[]) => { for (const k of ks) if (atual![k]?.[0]) return atual![k][0]; return ""; };
    const titulo = limpo(um("TI", "T1", "CT", "BT"));
    if (!titulo) ignoradas++;
    else refs.push({ titulo, autores: [...(atual.AU ?? []), ...(atual.A1 ?? [])].map(nomeDireto).filter(Boolean).slice(0, 40), ano: anoDe(um("PY", "Y1", "DA")), veiculo: limpo(um("JO", "JF", "T2", "J2", "PB"), 200) || undefined, doi: doiLimpo(um("DO", "UR")), url: urlSegura(um("UR", "L2")) });
    atual = null;
  };
  for (const linha of t.split(/\r?\n/)) {
    const m = /^([A-Z][A-Z0-9])\s{1,2}-\s?(.*)$/.exec(linha);
    if (!m) continue;
    if (m[1] === "TY") { fechar(); atual = {}; continue; }
    if (m[1] === "ER") { fechar(); continue; }
    if (atual) (atual[m[1]] ??= []).push(m[2].trim());
  }
  fechar();
  return { refs, ignoradas };
}

export function lerReferencias(texto: string): Leitura {
  const cortado = typeof texto === "string" && texto.length > MAX_ARQUIVO_DE_REFERENCIAS, t = typeof texto === "string" ? texto.slice(0, MAX_ARQUIVO_DE_REFERENCIAS) : "";
  const formato: Formato | null = /^\s*TY\s{1,2}-/m.test(t) ? "ris" : /@[A-Za-z]+\s*\{/.test(t) ? "bibtex" : null;
  if (!formato) return { formato: null, refs: [], ignoradas: 0, cortado };
  const r = formato === "ris" ? lerRis(t) : lerBibtex(t);
  return { formato, refs: r.refs.slice(0, MAX_REFERENCIAS), ignoradas: r.ignoradas, cortado: cortado || r.refs.length > MAX_REFERENCIAS };
}

/** a referência lida, no formato das citações salvas (com a linha em ABNT). O id é o DOI, ou o título e o ano. */
export function emCitacoes(refs: readonly Referencia[], agora: number): SavedCitation[] {
  const vistos = new Set<string>(), saida: SavedCitation[] = [];
  for (const r of refs) {
    const id = r.doi ? r.doi.toLowerCase() : `imp:${r.titulo.toLowerCase().replace(/[^a-z0-9à-ÿ]+/g, "-").slice(0, 80)}:${r.ano ?? "sd"}`;
    if (vistos.has(id)) continue; vistos.add(id);
    const p: Paper = { id, title: r.titulo, authors: r.autores, year: r.ano, venue: r.veiculo, doi: r.doi, url: r.url, openAccess: false, sources: ["importada"] };
    saida.push({ id, abnt: formatAbntReference(p), title: r.titulo, authors: r.autores, year: r.ano, venue: r.veiculo, doi: r.doi, url: r.url, savedAt: agora, incomplete: !r.autores.length || !r.ano });
  }
  return saida;
}
export function resumoDaImportacao(l: Leitura, novas: number): string {
  if (!l.formato) return "Não reconheci o arquivo: exporte a biblioteca em BibTeX (.bib) ou RIS (.ris).";
  const n = l.refs.length, partes = [`${n} ${n === 1 ? "referência lida" : "referências lidas"} (${l.formato === "ris" ? "RIS" : "BibTeX"}), ${novas} ${novas === 1 ? "nova" : "novas"}.`];
  if (l.ignoradas) partes.push(`${l.ignoradas} sem título ${l.ignoradas === 1 ? "ficou" : "ficaram"} de fora.`);
  if (l.cortado) partes.push("O arquivo era grande demais e foi lido só em parte.");
  return partes.join(" ");
}
