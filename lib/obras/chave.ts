/**
 * lib/obras/chave.ts — a identidade de uma obra e a conversão de tudo que a Zaeon já conhece em Obra. PURO.
 *
 * A mesma obra chega por caminhos diferentes (a busca acadêmica com DOI, o Conselho só com título e endereço, a busca de
 * livros com a página da fonte). A chave faz todos caírem no MESMO registro: DOI > ISBN > arXiv > endereço > título+autor.
 * `fundir` junta o que cada caminho sabe sem perder o que o outro já tinha.
 */
import type { Paper } from "@/lib/scholar/types";
import type { LivroAchado } from "@/lib/livros/busca";
import { DOMINIOS_PROIBIDOS } from "@/lib/livros/busca";
import type { Source } from "@/lib/agent/contracts";
import type { Fonte } from "@/lib/estudo/gerador/referencias";
import { MAX_AUTORES, MAX_TITULO, type EstadoObra, type Obra, type TipoObra } from "./tipos";

const limpo = (s: unknown, max: number): string => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, max) : "");
const semAcento = (s: string): string => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const soLetras = (s: string): string => semAcento(s).replace(/[^a-z0-9]+/g, " ").trim();

/** "https://doi.org/10.1000/ABC." → "10.1000/abc" (ou "" se não é DOI) */
export function doiLimpo(v: unknown): string {
  const m = /10\.\d{4,9}\/[^\s"<>]+/i.exec(limpo(v, 300));
  return m ? m[0].replace(/[.,;)\]]+$/, "").toLowerCase() : "";
}

/** ISBN-10 ou ISBN-13 só com os dígitos (e o X final); "" se o tamanho não bate */
export function isbnLimpo(v: unknown): string {
  const d = limpo(v, 40).replace(/[^0-9xX]/g, "").toUpperCase();
  return d.length === 13 || d.length === 10 ? d : "";
}

export function arxivLimpo(v: unknown): string {
  const m = /(\d{4}\.\d{4,5})(v\d+)?/.exec(limpo(v, 80));
  return m ? m[1] : "";
}

/** Endereço que pode ser guardado e aberto: https, sem biblioteca pirata, sem credencial embutida. */
export function urlSegura(v: unknown): string | undefined {
  const s = limpo(v, 600);
  if (!/^https:\/\//i.test(s) || DOMINIOS_PROIBIDOS.test(s)) return undefined;
  try {
    const u = new URL(s);
    if (u.username || u.password) return undefined;
    return u.toString();
  } catch { return undefined; }
}

/** O endereço sem o que muda de uma visita para outra (rastreio, âncora, barra final). */
function urlCanonica(u: string): string {
  try {
    const x = new URL(u);
    x.hash = "";
    for (const k of [...x.searchParams.keys()]) if (/^(utm_|fbclid|gclid|ref$|source$)/i.test(k)) x.searchParams.delete(k);
    return `${x.hostname.replace(/^www\./, "")}${x.pathname.replace(/\/+$/, "")}${x.search}`.toLowerCase();
  } catch { return u.toLowerCase(); }
}

export type Identidade = { doi?: string; isbn?: string; arxivId?: string; url?: string; titulo: string; autores?: string[] };

/** A chave única da obra. Vazia = não dá para identificar (sem título e sem identificador): não vira obra. */
export function chaveDaObra(i: Identidade): string {
  const doi = doiLimpo(i.doi) || doiLimpo(i.url);
  if (doi) return `doi:${doi}`;
  const isbn = isbnLimpo(i.isbn);
  if (isbn) return `isbn:${isbn}`;
  const arxiv = arxivLimpo(i.arxivId) || (/arxiv\.org/i.test(i.url ?? "") ? arxivLimpo(i.url) : "");
  if (arxiv) return `arxiv:${arxiv}`;
  const t = soLetras(limpo(i.titulo, MAX_TITULO));
  const url = urlSegura(i.url);
  if (url) return `url:${urlCanonica(url)}`;
  if (t.length < 6) return "";
  const autor = soLetras((i.autores ?? [])[0] ?? "").split(" ").pop() ?? "";
  return `titulo:${t.slice(0, 120)}${autor ? `|${autor}` : ""}`;
}

/** Cor da lombada: sai da chave, então a mesma obra tem sempre a mesma cor (tons de encadernação, nunca neon). */
export function corDaCapa(chave: string): string {
  let h = 2166136261;
  for (let i = 0; i < chave.length; i++) { h ^= chave.charCodeAt(i); h = Math.imul(h, 16777619); }
  const tons = ["#5a2e2e", "#2e3f5a", "#2f4a3a", "#4a3a5c", "#5c4a2a", "#2c4a4f", "#4f2c44", "#3a3f2a", "#5a3a26", "#2a3350"];
  return tons[Math.abs(h) % tons.length];
}

const autoresLimpos = (v: unknown): string[] => {
  const lista = Array.isArray(v) ? v : typeof v === "string" ? v.split(v.includes(";") ? /\s*;\s*/ : /\s+(?:e|and|&)\s+/i) : [];
  return lista.map((a) => limpo(a, 80)).filter(Boolean).slice(0, MAX_AUTORES);
};
const anoLimpo = (v: unknown): number | undefined => {
  const n = Number(v);
  return Number.isInteger(n) && n > 1000 && n < 2200 ? n : undefined;
};

type Rascunho = Omit<Partial<Obra>, "chave" | "capaCor"> & { titulo: string };

/** Monta a Obra a partir do que se sabe; null se não dá para identificar. */
export function montarObra(r: Rascunho): Obra | null {
  const titulo = limpo(r.titulo, MAX_TITULO);
  const autores = autoresLimpos(r.autores);
  const doi = doiLimpo(r.doi) || undefined;
  const isbn = isbnLimpo(r.isbn) || undefined;
  const arxivId = arxivLimpo(r.arxivId) || undefined;
  const url = urlSegura(r.url);
  const chave = chaveDaObra({ doi, isbn, arxivId, url, titulo, autores });
  if (!chave || !titulo) return null;
  const catalogos = [...new Set((r.catalogos ?? []).map((c) => limpo(c, 40).toLowerCase()).filter(Boolean))];
  const estado: EstadoObra = r.estado === "retratada" || /^\s*retracted\b/i.test(titulo) ? "retratada" : catalogos.length ? "identificada" : "declarada";
  const paginas = Number.isInteger(r.paginas) && (r.paginas as number) > 0 && (r.paginas as number) < 20000 ? r.paginas : undefined;
  return {
    chave, titulo, autores, tipo: r.tipo ?? (isbn ? "livro" : doi || arxivId ? "artigo" : "pagina"),
    ano: anoLimpo(r.ano), veiculo: limpo(r.veiculo, 160) || undefined, doi, isbn, arxivId, url,
    pdfUrl: urlSegura(r.pdfUrl), lerUrl: urlSegura(r.lerUrl), licenca: limpo(r.licenca, 80) || undefined,
    idiomas: r.idiomas?.map((i) => limpo(i, 12)).filter(Boolean).slice(0, 8), paginas,
    capaUrl: urlSegura(r.capaUrl), capaCor: corDaCapa(chave),
    citacoes: Number.isInteger(r.citacoes) && (r.citacoes as number) >= 0 ? r.citacoes : undefined,
    catalogos, estado,
  };
}

/** Artigo da busca acadêmica (já veio de um catálogo: `sources`). */
export function obraDoArtigo(p: Paper): Obra | null {
  return montarObra({
    tipo: "artigo", titulo: p.title, autores: p.authors, ano: p.year, veiculo: p.venue, doi: p.doi, arxivId: p.arxivId,
    url: p.url, pdfUrl: p.openAccess ? p.pdfUrl : undefined, citacoes: p.citationCount, catalogos: p.sources,
  });
}

/** Livro da busca de livros (a fonte é o catálogo). */
export function obraDoLivro(l: LivroAchado & { isbn?: string; paginas?: number; capaUrl?: string }): Obra | null {
  return montarObra({
    tipo: "livro", titulo: l.titulo, autores: l.autores, ano: l.ano ?? undefined, url: l.paginaUrl, pdfUrl: l.pdfUrl ?? undefined,
    lerUrl: l.lerUrl ?? undefined, licenca: l.licenca ?? undefined, idiomas: l.idiomas, isbn: l.isbn, paginas: l.paginas,
    capaUrl: l.capaUrl, catalogos: [l.fonte],
  });
}

/** Fonte que o chat pôs numa evidência (só o que o modelo disse: fica "declarada" até um catálogo confirmar). */
/** O DOI que mora num endereço do doi.org ("https://doi.org/10.1000/abc"): assim a mesma obra, citada pelo chat com o
 *  endereço e achada pela pesquisa com o DOI, vira um registro só. Outros endereços não contam (podem só conter "10."). */
export function doiDoEndereco(url: unknown): string | undefined {
  try { const u = new URL(String(url)); return /^(dx\.)?doi\.org$/i.test(u.hostname) ? doiLimpo(decodeURIComponent(u.pathname)) || undefined : undefined; }
  catch { return undefined; }
}

export function obraDaFonteDoChat(s: Source | null | undefined): Obra | null {
  if (!s?.title) return null;
  return montarObra({ titulo: s.title, autores: autoresLimpos(s.authors), ano: s.year, doi: doiDoEndereco(s.url), url: s.url });
}

/** Referência numerada de uma lição (veio da busca acadêmica). */
export function obraDaFonteDaLicao(f: Fonte): Obra | null {
  return montarObra({ tipo: "artigo", titulo: f.titulo, autores: f.autores, ano: f.ano, veiculo: f.veiculo, doi: f.doi, url: f.url, catalogos: f.doi ? ["busca-academica"] : [] });
}

/** Fonte de uma afirmação do Conselho: { titulo, url?, citacao? }. */
export function obraDaFonteDoConselho(f: { titulo?: unknown; url?: unknown } | null | undefined): Obra | null {
  const titulo = limpo(f?.titulo, MAX_TITULO);
  return titulo ? montarObra({ titulo, doi: doiDoEndereco(f?.url), url: typeof f?.url === "string" ? f.url : undefined }) : null;
}

const ORDEM_ESTADO: Record<EstadoObra, number> = { declarada: 0, identificada: 1, retratada: 2 };

/**
 * Junta dois registros da MESMA obra: o que já existe fica, o que faltava entra, os catálogos somam.
 * O estado só sobe (declarada → identificada → retratada); a chave e a cor são as do registro que já existia.
 */
export function fundir(antiga: Obra, nova: Obra): Obra {
  const mais = <T,>(a: T | undefined, b: T | undefined): T | undefined => (a === undefined || a === null || a === "" ? b : a);
  const catalogos = [...new Set([...antiga.catalogos, ...nova.catalogos])];
  const estado = ORDEM_ESTADO[nova.estado] > ORDEM_ESTADO[antiga.estado] ? nova.estado : antiga.estado;
  return {
    ...antiga,
    // título e autores de catálogo valem mais do que os que o modelo escreveu
    titulo: antiga.estado === "declarada" && nova.estado !== "declarada" ? nova.titulo : antiga.titulo,
    autores: antiga.autores.length && !(antiga.estado === "declarada" && nova.estado !== "declarada" && nova.autores.length) ? antiga.autores : nova.autores,
    tipo: antiga.tipo === "pagina" ? nova.tipo : antiga.tipo,
    ano: mais(antiga.ano, nova.ano), veiculo: mais(antiga.veiculo, nova.veiculo), doi: mais(antiga.doi, nova.doi),
    isbn: mais(antiga.isbn, nova.isbn), arxivId: mais(antiga.arxivId, nova.arxivId), url: mais(antiga.url, nova.url),
    pdfUrl: mais(antiga.pdfUrl, nova.pdfUrl), lerUrl: mais(antiga.lerUrl, nova.lerUrl), licenca: mais(antiga.licenca, nova.licenca),
    idiomas: antiga.idiomas?.length ? antiga.idiomas : nova.idiomas, paginas: mais(antiga.paginas, nova.paginas),
    capaUrl: mais(antiga.capaUrl, nova.capaUrl),
    citacoes: Math.max(antiga.citacoes ?? -1, nova.citacoes ?? -1) >= 0 ? Math.max(antiga.citacoes ?? 0, nova.citacoes ?? 0) : undefined,
    catalogos, estado,
  };
}

/** "Silva, J.; Souza, M. (2020)" — a linha de autoria que a estante e o grafo mostram. */
export function autoria(o: Pick<Obra, "autores" | "ano">): string {
  const a = o.autores.length > 2 ? `${o.autores[0]} et al.` : o.autores.join(" e ");
  return [a, o.ano ? `(${o.ano})` : ""].filter(Boolean).join(" ");
}
