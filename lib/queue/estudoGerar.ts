/**
 * lib/queue/estudoGerar — fila `estudo-gerar`: o conteúdo das lições do estudo gerado, uma lição por job, na ordem
 * da trilha (prioridade = posição + 1; quem abre uma lição ainda vazia a passa pra frente com prioridade 0).
 *
 *   ESTUDO_QUEUE=1 (+ REDIS_URL) → BullMQ; o worker (ESTUDO_WORKER=1, instrumentation) consome com concurrency 2.
 *   Sem fila → as lições são geradas INLINE em segundo plano, uma por vez, no processo web.
 * Retry: 3 tentativas, backoff exponencial de 20 s. Esgotou → `contarFalha` (o estudo não fica "gerando" pra sempre).
 * No molde de lib/queue/rag.ts.
 */
import type { LicaoDb } from "@/lib/estudo/gerador/licao";

export const ESTUDO_GERAR_QUEUE = "estudo-gerar";
type Env = Record<string, string | undefined>;

export const filaEstudoLigada = (env: Env = process.env): boolean => env.ESTUDO_QUEUE === "1" && Boolean(env.REDIS_URL);

/** Pedaço da Queue do BullMQ que usamos (injetável em teste). */
export type FilaEstudo = {
  getJob(id: string): Promise<{
    getState(): Promise<string>; remove(): Promise<unknown>; changePriority?(o: { priority: number }): Promise<unknown>;
  } | null | undefined>;
  add(nome: string, data: { estudoId: string; noId: string }, opts: Record<string, unknown>): Promise<unknown>;
};

async function loadBullmq(): Promise<any | null> {
  try { const spec = "bull" + "mq"; return await import(/* webpackIgnore: true */ spec as any); } catch { return null; }
}

let _queue: any = null;
async function getQueue(): Promise<FilaEstudo | null> {
  if (!filaEstudoLigada()) return null;
  if (_queue) return _queue;
  const bull = await loadBullmq();
  if (!bull) return null;
  const { getRedisConnection } = await import("@/lib/queue/scholar");
  _queue = new bull.Queue(ESTUDO_GERAR_QUEUE, { connection: getRedisConnection() as any, defaultJobOptions: { removeOnComplete: 500, removeOnFail: 500 } });
  return _queue;
}

/** jobId fixo e SEM ":" (o BullMQ recusa) */
const idDoJob = (estudoId: string, noId: string) => `estgen_${estudoId}_${noId}`;

/** põe a lição na fila; job pendente fica como está, concluído/falho é removido antes (o BullMQ ignora id repetido) */
export async function enfileirarNaFilaEstudo(q: FilaEstudo, estudoId: string, noId: string, prioridade: number): Promise<void> {
  const jobId = idDoJob(estudoId, noId);
  const existente = await q.getJob(jobId);
  if (existente) {
    const estado = await existente.getState();
    if (estado !== "failed" && estado !== "completed") return;
    await existente.remove();
  }
  await q.add("licao", { estudoId, noId }, { jobId, priority: prioridade, attempts: 3, backoff: { type: "exponential", delay: 20_000 } });
}

/** a pessoa abriu uma lição que ainda não foi gerada: ela passa na frente das outras (true = mudou algo) */
export async function priorizarLicao(q: FilaEstudo, estudoId: string, noId: string): Promise<boolean> {
  const j = await q.getJob(idDoJob(estudoId, noId));
  if (!j || !j.changePriority) return false;
  const estado = await j.getState();
  if (estado !== "waiting" && estado !== "prioritized") return false;
  await j.changePriority({ priority: 0 });
  return true;
}

/** a rota de priorizar: sem fila (inline), não há o que passar na frente */
export async function priorizarNaFila(estudoId: string, noId: string): Promise<boolean> {
  try {
    const q = await getQueue();
    return q ? await priorizarLicao(q, estudoId, noId) : false;
  } catch (e) {
    console.warn("[estudo-gerar] não priorizei:", estudoId, noId, (e as Error)?.message);
    return false;
  }
}

async function dbReal(): Promise<LicaoDb> {
  const { prisma } = await import("@/src/lib/prisma");
  return prisma as unknown as LicaoDb;
}

/** sem fila: as lições, uma por vez, em segundo plano; erro numa lição conta a falha e segue pra próxima */
async function gerarInline(estudoId: string, ordem: string[]): Promise<void> {
  const { gerarLicao, contarFalha } = await import("@/lib/estudo/gerador/licao");
  const db = await dbReal();
  for (const noId of ordem) {
    try { await gerarLicao({ db }, estudoId, noId); } catch (e) {
      console.warn("[estudo-gerar] lição inline falhou:", estudoId, noId, (e as Error)?.message);
      await contarFalha(db, estudoId, noId);
    }
  }
}

/** agenda o conteúdo de todas as lições. "fila" (BullMQ) ou "inline" (segundo plano, sem aguardar) */
export async function enfileirarGeracao(estudoId: string, ordem: string[]): Promise<"fila" | "inline"> {
  try {
    const q = await getQueue();
    if (q) {
      for (let i = 0; i < ordem.length; i++) await enfileirarNaFilaEstudo(q, estudoId, ordem[i], i + 1);
      return "fila";
    }
  } catch (e) {
    console.warn("[estudo-gerar] fila indisponível, gerando inline:", (e as Error)?.message);
  }
  void gerarInline(estudoId, ordem).catch((e) => console.warn("[estudo-gerar] inline parou:", estudoId, (e as Error)?.message));
  return "inline";
}

/** Worker BullMQ (instrumentation, ESTUDO_WORKER=1). */
export async function iniciarWorkerEstudo(env: Env = process.env): Promise<boolean> {
  if (env.ESTUDO_WORKER !== "1" || !filaEstudoLigada(env)) return false;
  const bull = await loadBullmq();
  if (!bull) return false;
  const { Worker } = bull as { Worker: new (n: string, p: (job: any) => Promise<unknown>, o: Record<string, unknown>) => { on(ev: string, fn: (...a: any[]) => void): void } };
  const { getRedisConnection } = await import("@/lib/queue/scholar");
  const { gerarLicao, contarFalha } = await import("@/lib/estudo/gerador/licao");
  const { deveMarcarFalhaFinal } = await import("@/lib/queue/rag");
  const db = await dbReal();
  const worker = new Worker(ESTUDO_GERAR_QUEUE, async (job) => {
    const estudoId = String(job.data?.estudoId ?? ""), noId = String(job.data?.noId ?? "");
    if (!estudoId || !noId) return null;
    return gerarLicao({ db }, estudoId, noId); // lança ⇒ o BullMQ tenta de novo
  }, { connection: getRedisConnection()! as any, concurrency: 2 });
  worker.on("failed", (job: any, e: Error) => {
    console.error("[estudo-worker] job falhou:", job?.id, e?.message);
    if (deveMarcarFalhaFinal(job)) void contarFalha(db, String(job?.data?.estudoId ?? ""), String(job?.data?.noId ?? ""));
  });
  worker.on("error", (e: Error) => console.error("[estudo-worker] erro", e?.message));
  console.log(`[estudo-worker] ouvindo "${ESTUDO_GERAR_QUEUE}" (concurrency=2)`);
  return true;
}
