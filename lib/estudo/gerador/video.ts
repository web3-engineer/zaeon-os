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

export const conteudoDoVideo = (v: VideoAchado) => `[${v.titulo}${v.canal ? ` — ${v.canal}` : ""}](https://www.youtube.com/watch?v=${v.id})\n`;

/** o arquivo é um vídeo guardado pelo gerador? (uma linha só, apontando para o YouTube) */
export function videoDoConteudo(conteudo: string): { id: string; rotulo: string } | null {
  const m = /^\s*\[([^\]\n]{1,240})\]\(https:\/\/(?:www\.)?youtube\.com\/watch\?v=([A-Za-z0-9_-]{11})\)\s*$/.exec(conteudo ?? "");
  return m ? { id: m[2], rotulo: m[1] } : null;
}
