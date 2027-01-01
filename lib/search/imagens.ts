/**
 * BUSCA DE IMAGENS na web, só em acervo de licença aberta: Wikimedia Commons. Cada achado vem com a página do
 * arquivo, a miniatura, a licença e o autor, para a Aura poder mostrar e CREDITAR. Não busca em banco de imagens
 * comercial nem em buscador geral: imagem sem licença clara não entra. Nunca lança.
 */
type Fetch = typeof fetch;
export type ImagemAchada = { titulo: string; pagina: string; miniatura: string; licenca: string; autor: string; mime: string };
export type BuscaDeImagens = { ok: true; imagens: ImagemAchada[] } | { ok: false; code: "no_results" | "web_error"; error: string };

export const IMAGENS_MAX = 6;
const MIMES = new Set(["image/jpeg", "image/png", "image/svg+xml", "image/webp", "image/gif"]);
/** o autor vem em HTML do Commons: fica só o texto, curto */
export const semHtml = (s: unknown, max = 80): string => String(s ?? "").replace(/<[^>]*>/g, " ").replace(/&[a-z#0-9]+;/gi, " ").replace(/\s+/g, " ").trim().slice(0, max);
const soCommons = (u: unknown): string => { const s = String(u ?? ""); return /^https:\/\/(commons|upload|thumb)\.wikimedia\.org\//.test(s) ? s : ""; };

export function lerCommons(j: any, max = IMAGENS_MAX): ImagemAchada[] {
  const paginas = Object.values((j?.query?.pages ?? {}) as Record<string, any>).sort((a, b) => (a?.index ?? 99) - (b?.index ?? 99));
  const saida: ImagemAchada[] = [];
  for (const p of paginas) {
    const ii = p?.imageinfo?.[0], m = ii?.extmetadata ?? {};
    const pagina = soCommons(ii?.descriptionurl), miniatura = soCommons(ii?.thumburl), licenca = semHtml(m?.LicenseShortName?.value, 40);
    // sem licença declarada, sem miniatura ou de tipo que não é imagem: fica de fora
    if (!pagina || !miniatura || !licenca || !MIMES.has(String(ii?.mime))) continue;
    saida.push({ titulo: semHtml(String(p?.title ?? "").replace(/^File:/i, "").replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[_-]+/g, " "), 120), pagina, miniatura, licenca, autor: semHtml(m?.Artist?.value) || "autor não informado", mime: String(ii.mime) });
    if (saida.length >= max) break;
  }
  return saida;
}

export async function buscarImagens(consulta: string, o: { fetchImpl?: Fetch; max?: number; timeoutMs?: number } = {}): Promise<BuscaDeImagens> {
  const q = String(consulta ?? "").trim().slice(0, 200);
  if (!q) return { ok: false, code: "no_results", error: "consulta vazia" };
  const max = Math.max(1, Math.min(IMAGENS_MAX, o.max ?? IMAGENS_MAX));
  const params = new URLSearchParams({ action: "query", format: "json", generator: "search", gsrsearch: q, gsrnamespace: "6", gsrlimit: String(max * 2), prop: "imageinfo", iiprop: "url|extmetadata|mime", iiurlwidth: "640" });
  try {
    const r = await (o.fetchImpl ?? fetch)(`https://commons.wikimedia.org/w/api.php?${params}`, { signal: AbortSignal.timeout(o.timeoutMs ?? 8_000), headers: { Accept: "application/json", "User-Agent": "study-image-search/1.0" } });
    if (!r.ok) return { ok: false, code: "web_error", error: `acervo de imagens respondeu HTTP ${r.status}` };
    const j: any = await r.json();
    // o Commons devolve 200 com {error} quando a busca está sobrecarregada
    if (j?.error) return { ok: false, code: "web_error", error: "o acervo de imagens está ocupado agora; tente de novo em instantes" };
    const imagens = lerCommons(j, max);
    return imagens.length ? { ok: true, imagens } : { ok: false, code: "no_results", error: "nenhuma imagem de licença aberta para essa busca" };
  } catch (e) { return { ok: false, code: "web_error", error: `busca de imagens falhou: ${String((e as Error)?.message ?? e).slice(0, 120)}` }; }
}
