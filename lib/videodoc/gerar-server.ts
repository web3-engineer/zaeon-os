/**
 * VÍDEO DO DOCUMENTO — a GERAÇÃO (servidor, sem GPU). Roteiro (modelo padrão da casa) → checagem contra o texto →
 * narração FRASE A FRASE com a voz local da Zaeon (voice-engine, lib/voice/sintetizar) → um WAV só, com o início de cada frase no `meta` (a duração de
 * cada WAV dá o tempo exato — sem alinhador de fala). O player do navegador sincroniza slides, tópicos e o destaque
 * por esses tempos, e a boca do holograma pelo volume. Grava em `.studio/<id>.wav` + `StudioArtifact.meta`.
 */
import { readWav } from "@/lib/studio/wav";
import { CHECAGEM_SYSTEM, ROTEIRO_SYSTEM, frasesEmOrdem, inicios, lerRoteiro, promptChecagem, promptRoteiro, type Roteiro } from "./roteiro";

export const VOZ_ZAEON = "leda";
/** Frases narradas ao mesmo tempo: o mesmo número de vagas do motor de voz (ZAEON_TTS_VAGAS no compose). Mais que
 *  isso só faz fila lá dentro e gasta o prazo de cada frase esperando. */
const TTS_PARALELO = 2;

/** 429 de cota (Vertex) — espera e tenta de novo; outro erro relança na hora. */
export const ehCota429 = (e: unknown): boolean => /_http_429\b|RESOURCE_EXHAUSTED|quota exceeded/i.test((e as Error)?.message ?? String(e));

/** Espera antes da tentativa `i` (0-based) depois de um 429: 8 s, 16 s, 32 s, 60 s… */
export const esperaCota = (i: number): number => Math.min(60_000, 8_000 * 2 ** i);

/** Chama `fn`; num 429, espera (esperaCota) e tenta de novo até `tentativas` vezes no total. */
export async function comEsperaDeCota<T>(fn: () => Promise<T>, tentativas = 6, dormir = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))): Promise<T> {
  for (let i = 0; ; i++) {
    try { return await fn(); } catch (e) {
      if (!ehCota429(e) || i >= tentativas - 1) throw e;
      await dormir(esperaCota(i));
    }
  }
}

export type GerarDeps = {
  gen: <T>(system: string, user: string) => Promise<T>;
  tts: (texto: string) => Promise<Buffer>;   // um WAV
  concat: (wavs: Buffer[]) => Buffer;
  gravar: (artId: string, wav: Buffer) => Promise<void>;
  /** apaga o áudio gravado (quando o registro do "pronto" falha, o arquivo não pode ficar órfão no disco) */
  apagar?: (artId: string) => Promise<void>;
  marcar: (artId: string, data: { status: "running" | "done" | "error"; meta?: unknown; error?: string; mime?: string; storageRef?: string }) => Promise<void>;
};
export type MetaVideoDoc = { chave: string; publico: boolean; blueprints: string[]; documento: { titulo: string; tipo: string; url?: string }; roteiro?: Roteiro; tempos?: number[]; duracao?: number };

/** duração de um WAV em segundos */
export function duracaoWav(wav: Buffer): number {
  const { fmt, data } = readWav(wav);
  return data.length / (fmt.sampleRate * fmt.channels * (fmt.bitsPerSample / 8));
}

export async function gerarVideoDoc(artId: string, entrada: { titulo: string; texto: string; meta: MetaVideoDoc }, d: GerarDeps): Promise<"done" | "error"> {
  try {
    await d.marcar(artId, { status: "running" });
    const bruto = lerRoteiro(await d.gen<unknown>(ROTEIRO_SYSTEM, promptRoteiro(entrada)));
    if (!bruto) throw new Error("o roteiro não saiu (o documento tem texto suficiente?)");
    // a checagem só troca o roteiro se devolver um válido (falhou → fica o primeiro)
    const roteiro = lerRoteiro(await d.gen<unknown>(CHECAGEM_SYSTEM, promptChecagem(bruto, entrada.texto)).catch(() => null)) ?? bruto;
    const frases = frasesEmOrdem(roteiro), wavs: Buffer[] = new Array(frases.length);
    for (let i = 0; i < frases.length; i += TTS_PARALELO) {
      const lote = frases.slice(i, i + TTS_PARALELO);
      const got = await Promise.all(lote.map((f) => d.tts(f.fala)));
      got.forEach((w, k) => { wavs[i + k] = w; });
    }
    const { tempos, total } = inicios(wavs.map(duracaoWav));
    await d.gravar(artId, d.concat(wavs));
    try {
      await d.marcar(artId, { status: "done", mime: "audio/wav", storageRef: "wav", meta: { ...entrada.meta, roteiro, tempos, duracao: total } });
    } catch (e) {
      // o áudio já está no disco com este id; a nova tentativa cria OUTRO id — sem apagar, este ficaria para sempre
      await d.apagar?.(artId).catch(() => null);
      throw e;
    }
    return "done";
  } catch (e: unknown) {
    await d.marcar(artId, { status: "error", error: (e instanceof Error ? e.message : String(e)).slice(0, 300), meta: entrada.meta }).catch(() => null);
    return "error";
  }
}

/** as dependências reais (Vertex + storage do Studio + Prisma) */
export async function depsReais(userId: string): Promise<GerarDeps> {
  const [{ llmJson }, { MODELO_PADRAO }, { sintetizarVoz }, { concatWav }, { writeStudioFile, deleteStudioFile }, { prisma }] = await Promise.all([
    import("@/lib/scholar/llm"), import("@/lib/llm/modelos"), import("@/lib/voice/sintetizar"), import("@/lib/studio/wav"), import("@/lib/studio/storage"), import("@/src/lib/prisma"),
  ]);
  return {
    gen: <T,>(system: string, user: string) => llmJson<T>(system, user, { temperature: 0.3, model: MODELO_PADRAO, timeoutMs: 90_000, ctx: { agentKey: "zaeon", surface: "estudos", userId, phase: "videodoc" } }),
    tts: async (texto) => {
      const a = await comEsperaDeCota(() => sintetizarVoz(texto, VOZ_ZAEON, 45_000));
      if (!a?.audio_base64) throw new Error("a voz da Zaeon falhou");
      return Buffer.from(a.audio_base64, "base64");
    },
    concat: concatWav,
    gravar: async (artId, wav) => { await writeStudioFile(artId, "wav", wav); },
    apagar: (artId) => deleteStudioFile(artId, "wav"),
    // o `meta` é relido e MESCLADO: blueprints que ganharam acesso durante a geração (minutos) não se perdem
    marcar: async (artId, data) => {
      let d: Record<string, unknown> = data;
      if (data.meta) {
        const atual = await prisma.studioArtifact.findUnique({ where: { id: artId }, select: { meta: true } });
        const m0 = (atual?.meta ?? {}) as Partial<MetaVideoDoc>, m1 = data.meta as MetaVideoDoc;
        d = { ...data, meta: { ...m0, ...m1, blueprints: [...new Set([...(m0.blueprints ?? []), ...(m1.blueprints ?? [])])].slice(-50) } };
      }
      await prisma.studioArtifact.update({ where: { id: artId }, data: d as never });
    },
  };
}
