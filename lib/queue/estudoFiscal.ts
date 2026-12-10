/**
 * lib/queue/estudoFiscal — fila `estudo-fiscal`: o Fiscal julga cada entrega de tarefa do estudo do grupo (fatia 3).
 *
 *   Mesma chave da fila do gerador: ESTUDO_QUEUE=1 (+ REDIS_URL) → BullMQ; o worker (ESTUDO_WORKER=1) consome.
 *   Sem fila → julga INLINE em segundo plano, no processo web.
 * Retry: 3 tentativas, backoff exponencial de 20 s (fila ou inline). Esgotou → `desistirDaEntrega` (a entrega vai pro dono
 * do estudo). A rota GET reenvia o que ficou "entregue" mais de 10 min (job perdido num deploy: `paradasNoFiscal`).
 * No molde de lib/queue/estudoGerar.ts.
 */
import type { TarefasDb } from "@/lib/estudo/tarefas/server";
import { filaEstudoLigada } from "./estudoGerar";

export const ESTUDO_FISCAL_QUEUE = "estudo-fiscal";
type Env = Record<string, string | undefined>;

export type FilaFiscal = {
  getJob(id: string): Promise<{ getState(): Promise<string>; remove(): Promise<unknown> } | null | undefined>;
  add(nome: string, data: { tarefaId: string; entregaEm: number }, opts: Record<string, unknown>): Promise<unknown>;
};

async function loadBullmq(): Promise<any | null> {
  try { const spec = "bull" + "mq"; return await import(/* webpackIgnore: true */ spec as any); } catch { return null; }
}

let _queue: any = null;
async function getQueue(): Promise<FilaFiscal | null> {
  if (!filaEstudoLigada()) return null;
  if (_queue) return _queue;
  const bull = await loadBullmq();
  if (!bull) return null;
  const { getRedisConnection } = await import("@/lib/queue/scholar");
  _queue = new bull.Queue(ESTUDO_FISCAL_QUEUE, { connection: getRedisConnection() as any, defaultJobOptions: { removeOnComplete: 500, removeOnFail: 500 } });
  return _queue;
}

/** um job por ENTREGA (a mesma tarefa entregue de novo é outro job); sem ":" (o BullMQ recusa) */
export const idDoJobFiscal = (tarefaId: string, entregaEm: number) => `estfis_${tarefaId}_${entregaEm}`;

export async function enfileirarNaFilaFiscal(q: FilaFiscal, tarefaId: string, entregaEm: number): Promise<void> {
  const jobId = idDoJobFiscal(tarefaId, entregaEm);
  const existente = await q.getJob(jobId);
  if (existente) {
    const estado = await existente.getState();
    if (estado !== "failed" && estado !== "completed") return;
    await existente.remove();
  }
  await q.add("entrega", { tarefaId, entregaEm }, { jobId, attempts: 3, backoff: { type: "exponential", delay: 20_000 } });
}

async function dbReal(): Promise<TarefasDb> {
  const { prisma } = await import("@/src/lib/prisma");
  return prisma as unknown as TarefasDb;
}

/** sem fila: o mesmo retry do BullMQ (3 tentativas, 20 s → 40 s), em segundo plano no processo web */
export async function julgarInline(tarefaId: string, entregaEm: number, deps: { esperar?: (ms: number) => Promise<void>; db?: TarefasDb } = {}): Promise<void> {
  const { processarEntrega, desistirDaEntrega } = await import("@/lib/estudo/fiscal/julgar");
  const db = deps.db ?? (await dbReal());
  const esperar = deps.esperar ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    if (tentativa) await esperar(20_000 * 2 ** (tentativa - 1));
    try { await processarEntrega(db, tarefaId, entregaEm); return; } catch (e) {
      console.warn("[estudo-fiscal] inline falhou:", tarefaId, `tentativa ${tentativa + 1}`, (e as Error)?.message);
    }
  }
  await desistirDaEntrega(db, tarefaId, entregaEm).catch(() => undefined);
}

/** manda a entrega pro Fiscal. "fila" (BullMQ) ou "inline" (segundo plano, sem aguardar). Nunca lança. */
export async function enfileirarFiscal(tarefaId: string, entregaEm: number): Promise<"fila" | "inline"> {
  try {
    const q = await getQueue();
    if (q) { await enfileirarNaFilaFiscal(q, tarefaId, entregaEm); return "fila"; }
  } catch (e) {
    console.warn("[estudo-fiscal] fila indisponível, julgando inline:", (e as Error)?.message);
  }
  void julgarInline(tarefaId, entregaEm).catch(() => undefined);
  return "inline";
}

/** Worker BullMQ (instrumentation, ESTUDO_WORKER=1). */
export async function iniciarWorkerFiscal(env: Env = process.env): Promise<boolean> {
  if (env.ESTUDO_WORKER !== "1" || !filaEstudoLigada(env)) return false;
  const bull = await loadBullmq();
  if (!bull) return false;
  const { Worker } = bull as { Worker: new (n: string, p: (job: any) => Promise<unknown>, o: Record<string, unknown>) => { on(ev: string, fn: (...a: any[]) => void): void } };
  const { getRedisConnection } = await import("@/lib/queue/scholar");
  const { processarEntrega, desistirDaEntrega } = await import("@/lib/estudo/fiscal/julgar");
  const { deveMarcarFalhaFinal } = await import("@/lib/queue/rag");
  const db = await dbReal();
  const worker = new Worker(ESTUDO_FISCAL_QUEUE, async (job) => {
    const tarefaId = String(job.data?.tarefaId ?? "");
    const entregaEm = Number(job.data?.entregaEm);
    if (!tarefaId) return null;
    return processarEntrega(db, tarefaId, Number.isFinite(entregaEm) ? entregaEm : null); // lança ⇒ o BullMQ tenta de novo
  }, { connection: getRedisConnection()! as any, concurrency: 2 });
  worker.on("failed", (job: any, e: Error) => {
    console.error("[estudo-fiscal] job falhou:", job?.id, e?.message);
    if (deveMarcarFalhaFinal(job)) {
      const entregaEm = Number(job?.data?.entregaEm);
      void desistirDaEntrega(db, String(job?.data?.tarefaId ?? ""), Number.isFinite(entregaEm) ? entregaEm : null).catch(() => undefined);
    }
  });
  worker.on("error", (e: Error) => console.error("[estudo-fiscal] erro", e?.message));
  console.log(`[estudo-fiscal] ouvindo "${ESTUDO_FISCAL_QUEUE}" (concurrency=2)`);
  return true;
}
