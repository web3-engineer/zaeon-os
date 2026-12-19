/**
 * lib/estudo/gerador/curadoria — a CURADORIA do YouTube nas lições-chave (./chave). Não o 1º resultado da busca: os
 * candidatos passam por estatística (alcance, curtidas por visualização, duração) e pelos COMENTÁRIOS mais relevantes —
 * quem diz "finalmente entendi" vale mais que um milhão de visualizações sem nada dito.
 *
 * Só a YouTube Data API v3 (`YOUTUBE_API_KEY`): raspar `watch?v=` viola os termos e, de IP de servidor, o Google responde
 * com a página de verificação (lib/agent/toolsVideo). Custo por lição: busca 100 unidades + vídeos 1 + comentários 1 por
 * vídeo (~107 de 10 mil/dia). Os trechos de comentário saem SEM o nome de quem escreveu.
 */
type Env = Record<string, string | undefined>;
export type Curado = { id: string; titulo: string; canal: string; duracaoS: number; views: number; likes: number; nota: number; porque: string; trechos: string[] };
export type Curadoria = { videos: Curado[]; motivo?: "sem_chave" | "chave_recusada" | "cota" | "erro" };

const ID = /^[A-Za-z0-9_-]{11}$/;
const API = "https://www.googleapis.com/youtube/v3/";
export const MAX_TRECHO = 200;

const DIDATICA = /finalmente entendi|consegui entender|agora entendi|entendi tudo|melhor (explica|aula|v[ií]deo)|explica(ção|cao)? (muito |super )?(bem|clara|boa)|bem explicad|did[aá]tic|clareza|me salvou|salvou minha|ajudou (muito|demais)|finally (get|understand|understood)|best explanation|(so|very|really) (clear|well explained)|clearly explained|great explanation|explained (it )?(so )?well|makes sense now/i;
const CORRECAO = /na verdade|est[aá] errad|tem um erro|errou|corre[çc][ãa]o|corrigindo|actually,|mistake|is wrong|correction|typo/i;
const DUVIDA = /n[ãa]o entendi|alguém (me )?explica|d[uú]vida|confus|didn'?t (get|understand)|don'?t understand|\?\s*$/i;

export function sinaisDosComentarios(cs: string[]): { total: number; didatica: number; correcao: number; duvida: number } {
  const n = (re: RegExp) => cs.filter((c) => re.test(c)).length;
  return { total: cs.length, didatica: n(DIDATICA), correcao: n(CORRECAO), duvida: n(DUVIDA) };
}

/** a nota (maior = melhor): alcance (log) + aprovação (curtidas/visualização) + o peso da didática elogiada − dúvidas − duração ruim */
export function notaDoVideo(v: { views: number; likes: number; duracaoS: number; comentarios: string[] }): { nota: number; sinais: ReturnType<typeof sinaisDosComentarios> } {
  const s = sinaisDosComentarios(v.comentarios);
  const alcance = Math.log10(Math.max(0, v.views) + 10);
  const aprovacao = Math.min(6, (v.likes / Math.max(1, v.views)) * 100);
  const p = (x: number) => (s.total ? x / s.total : 0);
  const duracao = v.duracaoS && (v.duracaoS < 4 * 60 || v.duracaoS > 75 * 60) ? -2 : 0;
  const nota = alcance + aprovacao + 12 * p(s.didatica) - 3 * p(s.duvida) + duracao;
  return { nota: Math.round(nota * 10) / 10, sinais: s };
}

export function duracaoIso(d: string): number {
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(d ?? "");
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : 0;
}

const limpo = (s: unknown, max: number) => String(s ?? "").replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, " ").trim().slice(0, max);
const corte = (s: string) => (s.length > MAX_TRECHO ? `${s.slice(0, MAX_TRECHO - 1).trimEnd()}…` : s);
const mil = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1).replace(".", ",")} mi` : n >= 1e3 ? `${Math.round(n / 1e3)} mil` : String(n));

class Cota extends Error {}
/** a chave existe mas o Google não aceita (API desligada no projeto, chave restrita ou inválida) */
const RECUSADA = new Set(["forbidden", "accessNotConfigured", "keyInvalid", "ipRefererBlocked", "badRequest"]);
async function pegar(f: typeof fetch, url: string, timeoutMs: number): Promise<{ ok: boolean; motivo?: string; j: any }> {
  const r = await f(url, { signal: AbortSignal.timeout(timeoutMs), redirect: "error", headers: { Accept: "application/json" } });
  const j = await r.json().catch(() => null);
  const motivo = j?.error?.errors?.[0]?.reason as string | undefined;
  if (!r.ok && (motivo === "quotaExceeded" || motivo === "dailyLimitExceeded" || r.status === 429)) throw new Cota();
  return { ok: r.ok, motivo, j };
}

export async function curarYoutube(busca: string, o: { fetchImpl?: typeof fetch; env?: Env; maxVideos?: number; maxComentarios?: number; idioma?: string; timeoutMs?: number } = {}): Promise<Curadoria> {
  const chave = (o.env ?? process.env).YOUTUBE_API_KEY?.trim();
  const q = busca.replace(/\s+/g, " ").trim().slice(0, 120);
  if (!chave) return { videos: [], motivo: "sem_chave" };
  if (q.length < 3) return { videos: [] };
  const f = o.fetchImpl ?? fetch, t = o.timeoutMs ?? 8_000, k = `&key=${encodeURIComponent(chave)}`;
  try {
    const s = await pegar(f, `${API}search?part=snippet&type=video&videoEmbeddable=true&safeSearch=strict&relevanceLanguage=${o.idioma ?? "pt"}&maxResults=${o.maxVideos ?? 6}&q=${encodeURIComponent(q)}${k}`, t);
    if (!s.ok) return { videos: [], motivo: RECUSADA.has(s.motivo ?? "") ? "chave_recusada" : "erro" };
    const base = ((s.j?.items ?? []) as any[]).map((it) => ({ id: String(it?.id?.videoId ?? ""), titulo: limpo(it?.snippet?.title, 140), canal: limpo(it?.snippet?.channelTitle, 80) })).filter((v) => ID.test(v.id) && v.titulo);
    if (!base.length) return { videos: [] };
    const st = await pegar(f, `${API}videos?part=statistics,contentDetails&id=${base.map((v) => v.id).join(",")}${k}`, t);
    const stats = new Map<string, any>(((st.ok ? st.j?.items : []) ?? []).map((it: any) => [String(it.id), it]));
    const videos: Curado[] = [];
    for (const v of base) {
      const it = stats.get(v.id);
      const views = Number(it?.statistics?.viewCount ?? 0), likes = Number(it?.statistics?.likeCount ?? 0), duracaoS = duracaoIso(it?.contentDetails?.duration ?? "");
      const c = await pegar(f, `${API}commentThreads?part=snippet&order=relevance&textFormat=plainText&maxResults=${o.maxComentarios ?? 40}&videoId=${v.id}${k}`, t);
      // só o TEXTO do comentário (o snippet traz o autor: fica de fora de propósito)
      const comentarios: string[] = c.ok ? ((c.j?.items ?? []) as any[]).map((x) => limpo(x?.snippet?.topLevelComment?.snippet?.textOriginal ?? x?.snippet?.topLevelComment?.snippet?.textDisplay, 2000)).filter(Boolean) : [];
      const { nota, sinais } = notaDoVideo({ views, likes, duracaoS, comentarios });
      const partes = [`${mil(views)} visualizações`, views ? `${((likes / views) * 100).toFixed(1).replace(".", ",")}% de curtidas` : ""];
      if (!c.ok) partes.push("comentários fechados");
      else if (sinais.total) {
        partes.push(`${sinais.didatica} de ${sinais.total} comentários elogiam a explicação`);
        if (sinais.correcao) partes.push(`${sinais.correcao} apontam correção (conferir)`);
        if (sinais.duvida) partes.push(`${sinais.duvida} ficaram com dúvida`);
      }
      const trechos = comentarios.filter((x) => DIDATICA.test(x)).slice(0, 2).concat(comentarios.filter((x) => CORRECAO.test(x)).slice(0, 1)).map(corte);
      videos.push({ ...v, duracaoS, views, likes, nota, porque: partes.filter(Boolean).join(" · "), trechos });
    }
    return { videos: videos.sort((a, b) => b.nota - a.nota) };
  } catch (e) {
    return { videos: [], motivo: e instanceof Cota ? "cota" : "erro" };
  }
}
