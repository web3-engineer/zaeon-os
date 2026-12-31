/**
 * lib/rag/tabelaEHtml.ts — planilha em texto (.csv/.tsv) e página salva (.html) → Markdown, para entrarem na base
 * pessoal pelo MESMO caminho do .txt/.md (lib/rag/textoArquivo lê os `#` como títulos). PURO, sem dependência.
 *
 * CSV: cada linha vira uma frase "coluna: valor; coluna: valor", porque é assim que a busca acha um dado e a
 * resposta consegue citar de que coluna ele veio; uma tabela Markdown cortada em trechos perderia o cabeçalho.
 * HTML: só o texto e os títulos. Script, estilo e o que não é conteúdo saem antes; nada da página é executado.
 * Excel e PowerPoint ficam de fora de propósito: são ZIP e pedem dependência nova.
 */
export const EXTENSOES_CSV = [".csv", ".tsv"] as const;
export const EXTENSOES_HTML = [".html", ".htm", ".xhtml"] as const;
const MIMES_CSV = ["text/csv", "text/tab-separated-values", "application/csv"], MIMES_HTML = ["text/html", "application/xhtml+xml"];
const tem = (f: { name?: string; type?: string }, mimes: string[], exts: readonly string[]) => mimes.includes(String(f.type ?? "").toLowerCase().split(";")[0].trim()) || exts.some((e) => String(f.name ?? "").toLowerCase().endsWith(e));
export const ehArquivoCsv = (f: { name?: string; type?: string }) => tem(f, MIMES_CSV, EXTENSOES_CSV);
export const ehArquivoHtml = (f: { name?: string; type?: string }) => tem(f, MIMES_HTML, EXTENSOES_HTML);
export function semExtensaoDeTabelaOuHtml(nome: string): string { const n = String(nome ?? "").trim(); for (const e of [...EXTENSOES_CSV, ...EXTENSOES_HTML]) if (n.toLowerCase().endsWith(e)) return n.slice(0, -e.length); return n; }

/** o texto do arquivo, como ele entra na base: tabela e página convertidas; qualquer outro texto passa igual */
export function textoParaABase(f: { name?: string; type?: string }, texto: string): string {
  if (ehArquivoCsv(f)) return csvParaMarkdown(texto, semExtensaoDeTabelaOuHtml(String(f.name ?? "")));
  if (ehArquivoHtml(f)) return htmlParaMarkdown(texto);
  return texto;
}

export const MAX_LINHAS_CSV = 5000, MAX_COLUNAS_CSV = 60, MAX_CELULA = 300, LINHAS_POR_BLOCO = 20;
/** o separador que mais aparece fora de aspas na primeira linha; na dúvida, vírgula */
export function separadorDe(texto: string): string {
  const primeira = String(texto ?? "").split(/\r?\n/, 1)[0] ?? ""; let aspas = false; const n: Record<string, number> = { ",": 0, ";": 0, "\t": 0, "|": 0 };
  for (const c of primeira) { if (c === '"') aspas = !aspas; else if (!aspas && c in n) n[c]++; }
  return Object.entries(n).sort((a, b) => b[1] - a[1])[0][1] > 0 ? Object.entries(n).sort((a, b) => b[1] - a[1])[0][0] : ",";
}
/** CSV com aspas: aspas dobradas viram uma, separador e quebra de linha dentro de aspas ficam no valor. Para ao passar do teto de linhas. */
export function lerCsv(texto: string, sep = separadorDe(texto), max = MAX_LINHAS_CSV + 1): { linhas: string[][]; cortado: boolean } {
  const linhas: string[][] = []; let linha: string[] = [], campo = "", aspas = false, i = 0; const s = String(texto ?? "");
  const fecha = () => { linha.push(campo); campo = ""; if (linha.some((c) => c.trim())) linhas.push(linha); linha = []; };
  for (; i < s.length; i++) {
    const c = s[i];
    if (aspas) { if (c === '"') { if (s[i + 1] === '"') { campo += '"'; i++; } else aspas = false; } else campo += c; continue; }
    if (c === '"' && !campo.trim()) { aspas = true; campo = ""; }
    else if (c === sep) { linha.push(campo); campo = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && s[i + 1] === "\n") i++; fecha(); if (linhas.length >= max) return { linhas, cortado: s.slice(i + 1).trim().length > 0 }; }
    else campo += c;
  }
  if (campo || linha.length) fecha();
  return { linhas, cortado: false };
}
const celula = (v: string) => v.replace(/\s+/g, " ").trim().slice(0, MAX_CELULA);
export function csvParaMarkdown(texto: string, titulo: string): string {
  const { linhas, cortado } = lerCsv(texto); if (!linhas.length) return "";
  const cab = linhas[0].slice(0, MAX_COLUNAS_CSV).map((c, i) => celula(c) || `coluna ${i + 1}`), dados = linhas.slice(1, MAX_LINHAS_CSV + 1), o: string[] = [];
  o.push(`# ${celula(titulo) || "Tabela"}`, "", `Tabela com ${dados.length} ${dados.length === 1 ? "linha" : "linhas"} e ${cab.length} ${cab.length === 1 ? "coluna" : "colunas"}: ${cab.join(", ")}.`);
  dados.forEach((l, n) => {
    if (n % LINHAS_POR_BLOCO === 0) o.push("");
    const pares = cab.map((c, i) => [c, celula(l[i] ?? "")] as const).filter(([, v]) => v).map(([c, v]) => `${c}: ${v}`);
    o.push(`Linha ${n + 1}. ${pares.join("; ")}`);
  });
  if (cortado || linhas.length - 1 > dados.length) o.push("", `Só as primeiras ${MAX_LINHAS_CSV} linhas da tabela foram lidas.`);
  return o.join("\n") + "\n";
}

const ENTIDADES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", hellip: "…", copy: "©", laquo: "«", raquo: "»" };
/** letras acentuadas por nome: página em português escrita com entidade é comum. O nome diferencia maiúscula (Aacute × aacute). */
const ACENTOS = "aacute:á,eacute:é,iacute:í,oacute:ó,uacute:ú,agrave:à,egrave:è,acirc:â,ecirc:ê,ocirc:ô,atilde:ã,otilde:õ,ccedil:ç,uuml:ü,ntilde:ñ,ordf:ª,ordm:º,deg:°";
for (const par of ACENTOS.split(",")) { const [n, c] = par.split(":"); ENTIDADES[n] = c; if (/^[a-z]/.test(c) || c.toUpperCase() !== c) ENTIDADES[n[0].toUpperCase() + n.slice(1)] = c.toUpperCase(); }
const ponto = (n: number) => (Number.isFinite(n) && n > 31 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : " ");
export const semEntidades = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (tudo, e: string) => (e[0] === "#" ? ponto(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENTIDADES[e] ?? ENTIDADES[e.toLowerCase()] ?? tudo));
/**
 * Troca cada bloco "abertura … fecho" numa passada só. Página malformada (milhares de aberturas sem fecho) não pode
 * custar tempo quadrático no servidor: um fecho que não foi achado uma vez não é procurado de novo, e as aberturas
 * usam [^<>] para nunca varrer além da próxima marca. Sem fecho: "corta" joga fora o resto (script, estilo), "deixa" segue.
 */
function trocarBlocos(s: string, abre: RegExp, fecho: (m: RegExpExecArray) => RegExp, por: (dentro: string, m: RegExpExecArray) => string, semFecho: "corta" | "deixa"): string {
  const nunca = new Set<string>(); let out = "", pos = 0, m: RegExpExecArray | null; abre.lastIndex = 0;
  while ((m = abre.exec(s))) {
    const f = fecho(m); let c: RegExpExecArray | null = null;
    if (!nunca.has(f.source)) { f.lastIndex = abre.lastIndex; c = f.exec(s); if (!c) nunca.add(f.source); }
    if (!c) { if (semFecho === "deixa") continue; out += s.slice(pos, m.index); pos = s.length; break; }
    out += s.slice(pos, m.index) + por(s.slice(abre.lastIndex, c.index), m); pos = c.index + c[0].length; abre.lastIndex = pos;
  }
  return out + s.slice(pos);
}
const chao = (s: string) => semEntidades(s.replace(/<[^<>]*>/g, " ")).replace(/\s+/g, " ").trim();
export function tituloDoHtml(html: string): string { const m = /<title\b[^<>]*>([^<]*)<\/title\s*>/i.exec(String(html ?? "").slice(0, 200_000)); return m ? chao(m[1]).slice(0, 200) : ""; }
export const MAX_HTML = 6_000_000;
export function htmlParaMarkdown(html: string): string {
  const cru = String(html ?? "").slice(0, MAX_HTML), titulo = tituloDoHtml(cru), M = "\u0001";
  let s = trocarBlocos(cru, /<!--/g, () => /-->/g, () => " ", "corta");
  s = trocarBlocos(s, /<(script|style|noscript|template|svg|head|iframe|object|select|textarea)\b[^<>]*>/gi, (m) => (m[1].toLowerCase() === "head" ? /<\/head\s*>|(?=<body\b)/gi : new RegExp(`</${m[1]}\\s*>`, "gi")), () => " ", "corta");
  s = trocarBlocos(s, /<(nav|button)\b[^<>]*>/gi, (m) => new RegExp(`</${m[1]}\\s*>`, "gi"), () => " ", "deixa");
  s = trocarBlocos(s, /<h([1-6])\b[^<>]*>/gi, (m) => new RegExp(`</h${m[1]}\\s*>`, "gi"), (t, m) => { const x = chao(t); return x ? `\n\n${M}${m[1]}${M}${x}\n\n` : " "; }, "deixa");
  s = s.replace(/<li\b[^<>]*>/gi, "\n- ").replace(/<br\s*\/?>/gi, "\n").replace(/<\/(td|th)\s*>/gi, " | ").replace(/<\/?(p|div|section|article|tr|ul|ol|table|blockquote|pre|header|footer|main|aside|figure|figcaption|dl|dt|dd|hr)\b[^<>]*>/gi, "\n\n");
  s = semEntidades(s.replace(/<[^<>]*>/g, " ")).replace(/\r/g, "");
  const linhas = s.split("\n").map((l) => l.replace(/[ \t\u00a0]+/g, " ").replace(/( \|)+ ?$/, "").trim()).map((l) => (l.startsWith(M) ? `${"#".repeat(Number(l[1]))} ${l.slice(3)}` : /^#{1,6}\s/.test(l) ? `\\${l}` : l === "-" ? "" : l));
  const corpo = linhas.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  if (!corpo) return "";
  return (titulo && !new RegExp(`^# ${titulo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "m").test(corpo) ? `# ${titulo}\n\n${corpo}` : corpo) + "\n";
}
