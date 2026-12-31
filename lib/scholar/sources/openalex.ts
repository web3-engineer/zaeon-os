import type { Paper } from "../types";
import { fetchWithRetry } from "../http";
import { codigoDaLicenca } from "../licenca";

export function reconstructAbstract(inv?: Record<string, number[]>): string | undefined {
  if (!inv) return undefined;
  const words: string[] = [];
  for (const [w, positions] of Object.entries(inv)) for (const pos of positions) words[pos] = w;
  return words.filter(Boolean).join(" ") || undefined;
}

export function parseOpenAlex(json: any): Paper[] {
  return (json?.results ?? []).map((w: any): Paper => {
    const doi = w.doi ? String(w.doi).replace(/^https?:\/\/doi\.org\//, "") : undefined;
    const pdf = w.open_access?.oa_url || w.primary_location?.pdf_url || undefined;
    return {
      id: doi ? `doi:${doi}` : `openalex:${w.id}`,
      title: w.title ?? "",
      authors: (w.authorships ?? []).map((a: any) => a.author?.display_name).filter(Boolean),
      year: w.publication_year ?? undefined,
      venue: w.primary_location?.source?.display_name || undefined,
      doi,
      url: w.id,
      pdfUrl: pdf,
      abstract: reconstructAbstract(w.abstract_inverted_index),
      citationCount: w.cited_by_count ?? undefined,
      openAccess: !!w.open_access?.is_oa,
      license: codigoDaLicenca(w.best_oa_location?.license) ?? codigoDaLicenca(w.primary_location?.license) ?? undefined,
      sources: ["openalex"],
    };
  });
}

/**
 * Identificação no OpenAlex. Desde 2026 pedido SEM chave sai de um orçamento diário grátis COMPARTILHADO pelo IP — na
 * VPS, por todo o tráfego da Zaeon; esgotado, tudo volta 429 até a meia-noite UTC (achado no E2E de nov/2026). Com
 * `OPENALEX_API_KEY` (gratuita, openalex.org) o orçamento é da Zaeon. O `mailto` segue como identificação educada.
 */
export function paramsOpenAlex(env: Record<string, string | undefined> = process.env): string {
  const chave = env.OPENALEX_API_KEY?.trim();
  const email = env.UNPAYWALL_EMAIL?.trim();
  return `${chave ? `&api_key=${encodeURIComponent(chave)}` : ""}${email ? `&mailto=${encodeURIComponent(email)}` : ""}`;
}

export async function searchOpenAlex(query: string, limit = 15): Promise<{ papers: Paper[]; status: "ok" | "rate_limited" | "error" }> {
  try {
    const url = `https://api.openalex.org/works?search=${encodeURIComponent(query)}&per-page=${limit}${paramsOpenAlex()}`;
    // 429 do OpenAlex = cota (diária) esgotada: volta na hora como rate_limited → a busca pausa a fonte e segue
    const res = await fetchWithRetry(url, {}, { retries: 3, repetir429: false });
    if (!res.ok) return { papers: [], status: res.status === 429 ? "rate_limited" : "error" };
    return { papers: parseOpenAlex(await res.json()), status: "ok" };
  } catch { return { papers: [], status: "error" }; }
}

/**
 * Os CLÁSSICOS de um assunto: a mesma busca, ordenada por citação e sem retratados. A busca por relevância traz o artigo
 * de nicho que repete as palavras; o estudo gerado quer também o que todo mundo da área cita (LeCun 2015, Rumelhart 1986).
 * Laboratório do estudo, dez/2026. Nunca lança.
 */
export async function searchOpenAlexClassicos(query: string, limit = 8, fetchImpl: typeof fetch = fetch,
  env: Record<string, string | undefined> = process.env): Promise<{ papers: Paper[]; status: "ok" | "rate_limited" | "error" }> {
  try {
    const url = `https://api.openalex.org/works?search=${encodeURIComponent(query)}&sort=cited_by_count:desc` +
      `&filter=is_retracted:false&per-page=${limit}${paramsOpenAlex(env)}`;
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(8_000) });
    if (!res.ok) return { papers: [], status: res.status === 429 ? "rate_limited" : "error" };
    return { papers: parseOpenAlex(await res.json()), status: "ok" };
  } catch { return { papers: [], status: "error" }; }
}

/**
 * Resumos por DOI, em lote (OpenAlex `filter=doi:a|b|…`, 50 por pedido). É o "enrichment" do PaperOrchestra: Crossref e
 * PubMed muitas vezes devolvem o paper SEM resumo, e sem resumo o escritor não sabe o que a fonte diz. Nunca lança.
 */
export async function resumosPorDoi(dois: readonly string[], fetchImpl: typeof fetch = fetch): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const limpos = [...new Set(dois.map((d) => String(d ?? "").trim().toLowerCase().replace(/^https?:\/\/(dx\.)?doi\.org\//, "")).filter((d) => /^10\.\d{3,}\//.test(d) && !/[|,]/.test(d)))];
  const params = paramsOpenAlex();
  for (let i = 0; i < limpos.length; i += 50) {
    const lote = limpos.slice(i, i + 50);
    try {
      const url = `https://api.openalex.org/works?filter=doi:${lote.map(encodeURIComponent).join("|")}&per-page=50&select=doi,abstract_inverted_index${params}`;
      const res = await fetchImpl(url);
      if (!res.ok) continue;
      const json: any = await res.json();
      for (const w of json?.results ?? []) {
        const doi = String(w?.doi ?? "").toLowerCase().replace(/^https?:\/\/doi\.org\//, "");
        const resumo = reconstructAbstract(w?.abstract_inverted_index);
        if (doi && resumo) out.set(doi, resumo);
      }
    } catch { /* lote perdido: os papers seguem sem resumo */ }
  }
  return out;
}
