/**
 * lib/queue/estudoVerificar — fila `estudo-verificar`: o Conselho verifica UMA lição por job (lib/estudo/verificar/motor).
 *
 *   ESTUDO_QUEUE=1 (+ REDIS_URL) → BullMQ; o worker sobe com ESTUDO_WORKER=1 e ESTUDO_VERIFICAR=1 (o mesmo processo do gerador).
 *   Sem fila → inline em segundo plano, UMA lição por vez no processo (emSerie): é trabalho de fundo, não disputa com a geração.
 * Sem retry do BullMQ: o motor nunca lança e marca a hora da próxima tentativa; quem recolhe é o relógio (app/api/estudo/verificar).
 * No molde de lib/queue/estudoConselho.ts.
 */
import { filaEstudoLigada } from "@/lib/queue/estudoGerar";
import { verificarOn } from "@/lib/estudo/verificar/flag";

export const ESTUDO_VERIFICAR_QUEUE = "estudo-verificar";
export type JobVerificar = { estudoId: string; noId: string };
type Env = Record<string, string | undefined>;

export type FilaVerificar = {
  getJob(id: string): Promise<{ getState(): Promise<string>; remove(): Promise<unknown> } | null | undefined>;
  add(nome: string, data: JobVerificar, opts: Record<string, unknown>): Promise<unknown>;
};

async function loadBullmq(): Promise<any | null> {
  try { const spec = "bull" + "mq"; return await import(/* webpackIgnore: true */ spec as any); } catch { return null; }
}

let _queue: any = null;
async function getQueue(): Promise<FilaVerificar | null> {
  if (!filaEstudoLigada()) return null;
  if (_queue) return _queue;
  const bull = await loadBullmq();
  if (!bull) return null;
  const { getRedisConnection } = await import("@/lib/queue/scholar");
  _queue = new bull.Queue(ESTUDO_VERIFICAR_QUEUE, { connection: getRedisConnection() as any, defaultJobOptions: { removeOnComplete: 500, removeOnFail: 500 } });
  return _queue;
}

/** jobId fixo e SEM ":" (o BullMQ recusa): a mesma lição nunca fica duas vezes na fila */
export const idDoJob = (j: JobVerificar): string => `estver_${j.estudoId}_${j.noId.replace(/[^A-Za-z0-9_-]/g, "_")}`;

/** job pendente fica como está; concluído/falho é removido antes (o BullMQ ignora id repetido). true = entrou */
export async function enfileirarNaFilaVerificar(q: FilaVerificar, job: JobVerificar): Promise<boolean> {
  const jobId = idDoJob(job), existente = await q.getJob(jobId);
  if (existente) {
    const estado = await existente.getState();
    if (estado !== "failed" && estado !== "completed") return false;
    await existente.remove();
  }
  await q.add("licao", job, { jobId, attempts: 1, priority: 10 });
  return true;
}

async function processar(job: JobVerificar): Promise<unknown> {
  const [{ verificarLicao }, { depsReais }, { emSerie }] = await Promise.all([import("@/lib/estudo/verificar/motor"), import("@/lib/estudo/verificar/deps.server"), import("@/lib/canal/serial")]);
  return emSerie("estudo-verificar", async () => verificarLicao(await depsReais(job.estudoId), job.estudoId, job.noId)); // uma lição por vez no processo
}

/** "fila" (BullMQ) ou "inline" (segundo plano, sem aguardar). Nunca lança. */
export async function enfileirarVerificacao(job: JobVerificar): Promise<"fila" | "inline"> {
  try {
    const q = await getQueue();
    if (q) { await enfileirarNaFilaVerificar(q, job); return "fila"; }
  } catch (e) {
    console.warn("[estudo-verificar] fila indisponível, rodando inline:", (e as Error)?.message);
  }
  void processar(job).catch((e) => console.warn("[estudo-verificar] inline falhou:", idDoJob(job), (e as Error)?.message));
  return "inline";
}

/** a lição acabou de ser gerada: registra como a IA a deixou e põe na fila. Com a chave desligada, não faz nada. Nunca lança. */
export async function aoGerarLicao(estudoId: string, noId: string, texto: string, env: Env = process.env): Promise<boolean> {
  if (!verificarOn(env)) return false;
  try {
    const [{ registrarLicaoGerada }, { dbVerificar }] = await Promise.all([import("@/lib/estudo/verificar/motor"), import("@/lib/estudo/verificar/deps.server")]);
    await registrarLicaoGerada(await dbVerificar(), estudoId, noId, texto);
    await enfileirarVerificacao({ estudoId, noId });
    return true;
  } catch (e) {
    console.warn("[estudo-verificar] não agendei:", estudoId, noId, (e as Error)?.message);
    return false;
  }
}

/** Worker BullMQ (instrumentation, ESTUDO_WORKER=1). Só sobe com ESTUDO_VERIFICAR=1. Uma lição por vez. */
export async function iniciarWorkerVerificar(env: Env = process.env): Promise<boolean> {
  if (env.ESTUDO_WORKER !== "1" || !filaEstudoLigada(env) || !verificarOn(env)) return false;
  const bull = await loadBullmq();
  if (!bull) return false;
  const { Worker } = bull as { Worker: new (n: string, p: (job: any) => Promise<unknown>, o: Record<string, unknown>) => { on(ev: string, fn: (...a: any[]) => void): void } };
  const { getRedisConnection } = await import("@/lib/queue/scholar");
  const worker = new Worker(ESTUDO_VERIFICAR_QUEUE, async (job) => {
    const d = job.data as JobVerificar;
    if (!d?.estudoId || !d?.noId) return null;
    return processar(d);
  }, { connection: getRedisConnection()! as any, concurrency: 1 });
  worker.on("failed", (job: any, e: Error) => console.error("[estudo-verificar] job falhou:", job?.id, e?.message));
  worker.on("error", (e: Error) => console.error("[estudo-verificar] erro", e?.message));
  console.log(`[estudo-verificar] ouvindo "${ESTUDO_VERIFICAR_QUEUE}" (concurrency=1)`);
  return true;
}
