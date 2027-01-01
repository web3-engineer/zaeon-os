/**
 * CAMINHAR PELAS CITAÇÕES: a partir de UM artigo (pelo DOI), os que o citam e os que ele cita, os mais citados
 * primeiro. É o passo que a busca por assunto não dá: achado um bom artigo, ver de onde ele veio e quem o continuou.
 * Fonte: OpenAlex (`filter=cites:` = quem cita; `filter=cited_by:` = o que ele cita). Nunca lança.
 */
import type { Paper } from "./types";
import { paramsOpenAlex, parseOpenAlex } from "./sources/openalex";

export type Relacao = "citado_por" | "cita";
export type Vizinhanca = { status: "ok" | "nao_achado" | "rate_limited" | "error" | "doi_invalido"; titulo?: string; total?: number; papers: Paper[] };
type Env = Record<string, string | undefined>;

/** aceita "10.x/y", "doi:10.x/y" e o endereço doi.org; devolve o DOI limpo ou null */
export function limparDoi(cru: unknown): string | null {
  const d = String(cru ?? "").trim().replace(/^doi:\s*/i, "").replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").toLowerCase();
  return /^10\.\d{4,9}\/[^\s|,?#&]{1,200}$/.test(d) ? d : null;
}
export function lerRelacao(cru: unknown): Relacao | null {
  const r = String(cru ?? "").trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (["citado_por", "quem_cita", "citam", "cited_by"].includes(r)) return "citado_por";
  if (["cita", "referencias", "referências", "cites", "references"].includes(r)) return "cita";
  return null;
}

export async function vizinhosDeCitacao(doiCru: unknown, relacao: Relacao, limite = 10, fetchImpl: typeof fetch = fetch, env: Env = process.env): Promise<Vizinhanca> {
  const doi = limparDoi(doiCru);
  if (!doi) return { status: "doi_invalido", papers: [] };
  const n = Math.max(1, Math.min(25, Math.floor(limite) || 10)), params = paramsOpenAlex(env);
  const falha = (s: number): Vizinhanca => ({ status: s === 404 ? "nao_achado" : s === 429 ? "rate_limited" : "error", papers: [] });
  try {
    const r1 = await fetchImpl(`https://api.openalex.org/works/doi:${encodeURI(doi)}?select=id,title${params}`, { signal: AbortSignal.timeout(8_000) });
    if (!r1.ok) return falha(r1.status);
    const obra: any = await r1.json();
    const id = /W\d+$/.exec(String(obra?.id ?? ""))?.[0];
    if (!id) return { status: "nao_achado", papers: [] };
    // no OpenAlex, `cites:X` = obras que citam X; `cited_by:X` = obras que X cita
    const filtro = relacao === "citado_por" ? "cites" : "cited_by";
    const r2 = await fetchImpl(`https://api.openalex.org/works?filter=${filtro}:${id},is_retracted:false&sort=cited_by_count:desc&per-page=${n}${params}`, { signal: AbortSignal.timeout(8_000) });
    if (!r2.ok) return falha(r2.status);
    const json: any = await r2.json();
    return { status: "ok", titulo: String(obra?.title ?? "") || undefined, total: Number(json?.meta?.count) || undefined, papers: parseOpenAlex(json) };
  } catch { return { status: "error", papers: [] }; }
}
