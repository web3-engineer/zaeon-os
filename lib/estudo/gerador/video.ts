/**
 * lib/estudo/gerador/video — UM vídeo por lição, quando existe: busca no YouTube (Data API v3, `YOUTUBE_API_KEY`) um vídeo
 * em português que pode ser embutido. Sem chave, sem resultado ou com erro = null (a lição sai sem vídeo; link inventado, nunca).
 * O arquivo do estudo guarda UMA linha `[título — canal](https://www.youtube.com/watch?v=ID)`: é assim que o Visor o
 * reconhece e mostra o player.
 */
export type VideoAchado = { id: string; titulo: string; canal: string };
type Env = Record<string, string | undefined>;

const ID = /^[A-Za-z0-9_-]{11}$/;
const limpo = (s: unknown, max: number) => String(s ?? "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/[\[\]\n\r]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

export async function buscarVideoDaLicao(busca: string, o: { fetchImpl?: typeof fetch; env?: Env; timeoutMs?: number } = {}): Promise<VideoAchado | null> {
  const chave = (o.env ?? process.env).YOUTUBE_API_KEY?.trim();
  const q = busca.replace(/\s+/g, " ").trim().slice(0, 120);
  if (!chave || q.length < 3) return null;
  const url = "https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&safeSearch=strict&relevanceLanguage=pt&videoDuration=medium&maxResults=5" +
    `&q=${encodeURIComponent(`${q} aula`)}&key=${encodeURIComponent(chave)}`;
  try {
    const r = await (o.fetchImpl ?? fetch)(url, { signal: AbortSignal.timeout(o.timeoutMs ?? 8_000) });
    if (!r.ok) return null;
    const j = (await r.json()) as { items?: { id?: { videoId?: string }; snippet?: { title?: string; channelTitle?: string } }[] };
    for (const it of j.items ?? []) {
      const id = it?.id?.videoId, titulo = limpo(it?.snippet?.title, 140);
      if (id && ID.test(id) && titulo) return { id, titulo, canal: limpo(it?.snippet?.channelTitle, 80) };
    }
    return null;
  } catch { return null; }
}

const COMUNS = new Set("para como com uma dos das que por sobre aula introducao entre pelo pela mais".split(" "));
const palavrasDe = (s: string) => new Set((s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().match(/[a-z0-9]{4,}/g) ?? []).filter((p) => !COMUNS.has(p)));

/**
 * O vídeo de uma lição. Na lição-CHAVE (a introdução e as mais difíceis) ele é CURADO: o de melhor nota pela audiência, a
 * duração e o que os comentários dizem (./curadoria). Nas outras, o 1º da busca oficial. Sem chave do YouTube, ou com ela
 * recusada, vale a busca pública (lib/search/videos), só com título que fala do assunto da lição e que o YouTube confirma existir.
 */
export async function melhorVideo(licao: string, estudo: string, chave: boolean, o: {
  curar?: (busca: string) => Promise<VideoAchado | null>; oficial?: (busca: string) => Promise<VideoAchado | null>;
  publica?: (busca: string) => Promise<{ id: string; titulo: string }[]>; confirmar?: (id: string) => Promise<VideoAchado | null>;
} = {}): Promise<VideoAchado | null> {
  const busca = `${licao} ${estudo}`;
  const curar = o.curar ?? (async (b) => { const v = (await (await import("./curadoria")).curarYoutube(`${b} aula`)).videos[0]; return v ? { id: v.id, titulo: limpo(v.titulo, 140), canal: limpo(v.canal, 80) } : null; });
  const publica = o.publica ?? (async (b) => (await import("@/lib/search/videos")).buscarVideos(b));
  const confirmar = o.confirmar ?? (async (id) => { const r = await (await import("@/lib/agent/toolsVideo")).buscarVideo(id); return r.ok ? { id, titulo: limpo(r.meta.titulo, 140), canal: limpo(r.meta.canal, 80) } : null; });
  const achado = (chave ? await curar(busca).catch(() => null) : null) ?? await (o.oficial ?? buscarVideoDaLicao)(busca).catch(() => null);
  if (achado) return achado;
  const assunto = palavrasDe(licao);
  const lista = await publica(`${busca} aula`).catch(() => []);
  for (const v of lista.filter((x) => ID.test(x.id) && [...palavrasDe(x.titulo)].some((p) => assunto.has(p))).slice(0, 3)) {
    const ok = await confirmar(v.id).catch(() => null);
    if (ok?.titulo) return ok;
  }
  return null;
}

export const conteudoDoVideo = (v: VideoAchado) => `[${v.titulo}${v.canal ? ` — ${v.canal}` : ""}](https://www.youtube.com/watch?v=${v.id})\n`;

/** o arquivo é um vídeo guardado pelo gerador? (uma linha só, apontando para o YouTube) */
export function videoDoConteudo(conteudo: string): { id: string; rotulo: string } | null {
  const m = /^\s*\[([^\]\n]{1,240})\]\(https:\/\/(?:www\.)?youtube\.com\/watch\?v=([A-Za-z0-9_-]{11})\)\s*$/.exec(conteudo ?? "");
  return m ? { id: m[2], rotulo: m[1] } : null;
}
