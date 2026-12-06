/**
 * Busca de VÍDEOS do YouTube (o modal de vídeo do fórum de estudos — lib/estudos/forum-server).
 * 1º o SearXNG da casa na categoria `videos` (só os resultados do YouTube); se ele não trouxer nenhum (o motor do
 * YouTube não foi conferido em toda instância), cai na busca web comum com `site:youtube.com` e tira o id dos links.
 * Nunca lança: sem nada, devolve [].
 */
import { idDoYoutube } from "@/lib/estudos/forum";
import { webSearch, provedoresConfigurados, WEB_TIMEOUT_MS } from "@/lib/search/web";

type Env = Record<string, string | undefined>;
export type VideoAchado = { id: string; titulo: string; canal?: string; duracao?: string };

const texto = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);

/** o JSON do SearXNG → só os vídeos do YouTube, sem repetir */
export function parseVideosSearxng(j: unknown): VideoAchado[] {
  const rs = Array.isArray((j as { results?: unknown })?.results) ? (j as { results: unknown[] }).results : [];
  const out: VideoAchado[] = [], vistos = new Set<string>();
  for (const r of rs) {
    const o = r as Record<string, unknown>, id = idDoYoutube(o?.url);
    if (!id || vistos.has(id)) continue;
    vistos.add(id);
    const canal = texto(o.author, 120), duracao = typeof o.length === "string" || typeof o.length === "number" ? texto(String(o.length), 20) : undefined;
    out.push({ id, titulo: texto(o.title, 200) ?? "Vídeo", ...(canal ? { canal } : {}), ...(duracao ? { duracao } : {}) });
  }
  return out;
}

/** há onde buscar? (o SearXNG ou qualquer provedor da busca web) */
export const buscaDeVideoConfigurada = (env: Env = process.env) => provedoresConfigurados(env).length > 0;

export async function buscarVideos(q: string, o: { env?: Env; fetchImpl?: typeof fetch } = {}): Promise<VideoAchado[]> {
  const env = o.env ?? process.env, f = o.fetchImpl ?? fetch;
  const consulta = q.trim().slice(0, 240);
  if (!consulta) return [];
  if (env.SEARXNG_URL) {
    const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), WEB_TIMEOUT_MS);
    try {
      const base = String(env.SEARXNG_URL).replace(/\/+$/, "");
      const r = await f(`${base}/search?q=${encodeURIComponent(consulta)}&format=json&categories=videos&language=pt-BR&safesearch=1`, { signal: ctrl.signal, headers: { Accept: "application/json" } });
      if (r.ok) { const vs = parseVideosSearxng(await r.json()); if (vs.length) return vs; }
    } catch { /* cai na busca web */ } finally { clearTimeout(t); }
  }
  const w = await webSearch(`site:youtube.com ${consulta}`, { env, fetchImpl: f, max: 10 });
  if (!w.ok) return [];
  const out: VideoAchado[] = [], vistos = new Set<string>();
  for (const r of w.results) {
    const id = idDoYoutube(r.url);
    if (!id || vistos.has(id)) continue;
    vistos.add(id);
    out.push({ id, titulo: texto(r.title.replace(/\s*-\s*YouTube\s*$/i, ""), 200) ?? "Vídeo" });
  }
  return out;
}
