/**
 * lib/queue/estudoConselho — fila `estudo-conselho`: o Conselho da Sala de Estudos (lib/conselho/orquestrador).
 * Um job "montar" por estudo e um job por (estudo, ciclo, nível).
 *
 *   ESTUDO_QUEUE=1 (+ REDIS_URL) → BullMQ; o worker sobe com ESTUDO_WORKER=1 (o MESMO processo do gerador e do Fiscal).
 *   Sem fila → inline em segundo plano, UM job por vez por estudo (emSerie).
 * Retry: 2 tentativas, 60 s entre elas. No molde de lib/queue/estudoGerar.ts.
 */
import { filaEstudoLigada } from "@/lib/queue/estudoGerar";
import { conselhoOn } from "@/lib/conselho/flag";
import type { JobConselho as JobDoOrquestrador } from "@/lib/conselho/orquestrador";
import type { JobContato } from "@/lib/conselho/acompanhar/ciclo";

/** Os jobs da fila: montar o conselho, debater um nível, e (C6) um contato do acompanhante. */
export type JobConselho = JobDoOrquestrador | JobContato;

export const ESTUDO_CONSELHO_QUEUE = "estudo-conselho";
type Env = Record<string, string | undefined>;

export type FilaConselho = {
  getJob(id: string): Promise<{ getState(): Promise<string>; remove(): Promise<unknown> } | null | undefined>;
  add(nome: string, data: JobConselho, opts: Record<string, unknown>): Promise<unknown>;
};

async function loadBullmq(): Promise<any | null> {
  try { const spec = "bull" + "mq"; return await import(/* webpackIgnore: true */ spec as any); } catch { return null; }
}

let _queue: any = null;
async function getQueue(): Promise<FilaConselho | null> {
  if (!filaEstudoLigada()) return null;
  if (_queue) return _queue;
  const bull = await loadBullmq();
  if (!bull) return null;
  const { getRedisConnection } = await import("@/lib/queue/scholar");
  _queue = new bull.Queue(ESTUDO_CONSELHO_QUEUE, { connection: getRedisConnection() as any, defaultJobOptions: { removeOnComplete: 500, removeOnFail: 500 } });
  return _queue;
}

/** jobId fixo e SEM ":" (o BullMQ recusa): a idempotência do job */
export const idDoJob = (j: JobConselho): string =>
  j.tipo === "montar" ? `cons_${j.estudoId}_montar` : j.tipo === "contato" ? `cont_${j.chave.replace(/[^A-Za-z0-9_-]/g, "_")}` : `cons_${j.estudoId}_${j.ciclo}_${j.nivel}`;

/** job pendente fica como está; concluído/falho é removido antes (o BullMQ ignora id repetido) */
export async function enfileirarNaFilaConselho(q: FilaConselho, job: JobConselho): Promise<boolean> {
  const jobId = idDoJob(job);
  const existente = await q.getJob(jobId);
  if (existente) {
    const estado = await existente.getState();
    if (estado !== "failed" && estado !== "completed") return false;
    await existente.remove();
  }
  await q.add(job.tipo, job, { jobId, attempts: 2, backoff: { type: "fixed", delay: 60_000 } });
  return true;
}

async function processar(job: JobConselho): Promise<unknown> {
  if (job.tipo === "contato") {
    const [{ fazerContato }, { depsCicloReais }, { emSerie }] = await Promise.all([
      import("@/lib/conselho/acompanhar/ciclo"), import("@/lib/conselho/deps.server"), import("@/lib/canal/serial"),
    ]);
    const deps = await depsCicloReais();
    return emSerie("conselho:contato", () => fazerContato(deps, job)); // um contato por vez no processo: o "1 por dia" de quem RECEBE (a pessoa ou o dono) não corre
  }
  const [{ processarJob }, { depsReais }, { emSerie }] = await Promise.all([
    import("@/lib/conselho/orquestrador"), import("@/lib/conselho/deps.server"), import("@/lib/canal/serial"),
  ]);
  const deps = await depsReais();
  return emSerie(`conselho:${job.estudoId}`, () => processarJob(deps, job)); // o mesmo estudo roda em série
}

/** "fila" (BullMQ) ou "inline" (segundo plano, sem aguardar). Nunca lança. */
export async function enfileirarConselho(job: JobConselho): Promise<"fila" | "inline"> {
  try {
    const q = await getQueue();
    if (q) { await enfileirarNaFilaConselho(q, job); return "fila"; }
  } catch (e) {
    console.warn("[estudo-conselho] fila indisponível, rodando inline:", (e as Error)?.message);
  }
  void processar(job).catch((e) => console.warn("[estudo-conselho] inline falhou:", idDoJob(job), (e as Error)?.message));
  return "inline";
}

/** Worker BullMQ (instrumentation, ESTUDO_WORKER=1). Só sobe com ESTUDO_CONSELHO=1. */
export async function iniciarWorkerConselho(env: Env = process.env): Promise<boolean> {
  if (env.ESTUDO_WORKER !== "1" || !filaEstudoLigada(env) || !conselhoOn(env)) return false;
  const bull = await loadBullmq();
  if (!bull) return false;
  const { Worker } = bull as { Worker: new (n: string, p: (job: any) => Promise<unknown>, o: Record<string, unknown>) => { on(ev: string, fn: (...a: any[]) => void): void } };
  const { getRedisConnection } = await import("@/lib/queue/scholar");
  const worker = new Worker(ESTUDO_CONSELHO_QUEUE, async (job) => {
    const d = job.data as JobConselho;
    if (!d?.estudoId || (d.tipo !== "montar" && d.tipo !== "no" && d.tipo !== "contato")) return null;
    return processar(d); // lança ⇒ o BullMQ tenta de novo
  }, { connection: getRedisConnection()! as any, concurrency: 2 });
  worker.on("failed", (job: any, e: Error) => console.error("[estudo-conselho] job falhou:", job?.id, e?.message));
  worker.on("error", (e: Error) => console.error("[estudo-conselho] erro", e?.message));
  console.log(`[estudo-conselho] ouvindo "${ESTUDO_CONSELHO_QUEUE}" (concurrency=2)`);
  return true;
}
