import { describe, it, expect, vi } from "vitest";
import { aoGerarLicao, enfileirarNaFilaVerificar, idDoJob, iniciarWorkerVerificar, type FilaVerificar } from "@/lib/queue/estudoVerificar";
import { podeTentar, varrer, type VarreduraDb } from "./varredura";
import type { VerificacaoRow } from "./motor";

const T = Date.UTC(2026, 11, 24, 12);
const v = (x: Partial<VerificacaoRow> = {}): VerificacaoRow => ({ id: "v", estudoId: "e", noId: "n", estado: "pendente", tentativas: 0, chamadas: 0, updatedAt: new Date(T - 60_000), ...x });

describe("a fila da verificação", () => {
  it("a mesma lição nunca fica duas vezes na fila; a que já terminou pode entrar de novo", async () => {
    const estados = new Map<string, string>(), add = vi.fn(async (_n: string, _d: unknown, o: Record<string, unknown>) => { estados.set(String(o.jobId), "waiting"); });
    const q: FilaVerificar = { getJob: async (id) => (estados.has(id) ? { getState: async () => estados.get(id)!, remove: async () => estados.delete(id) } : null), add };
    const job = { estudoId: "e1", noId: "no:1" };
    expect(idDoJob(job)).toBe("estver_e1_no_1");
    expect(await enfileirarNaFilaVerificar(q, job)).toBe(true);
    expect(await enfileirarNaFilaVerificar(q, job)).toBe(false);
    estados.set(idDoJob(job), "completed");
    expect(await enfileirarNaFilaVerificar(q, job)).toBe(true);
    expect(add).toHaveBeenCalledTimes(2);
  });
  it("com a chave desligada, gerar a lição não agenda nada e o worker não sobe", async () => {
    expect(await aoGerarLicao("e", "n", "texto", {})).toBe(false);
    expect(await aoGerarLicao("e", "n", "texto", { ESTUDO_VERIFICAR: "1" })).toBe(false);
    expect(await iniciarWorkerVerificar({ ESTUDO_WORKER: "1", ESTUDO_QUEUE: "1", REDIS_URL: "redis://x", ESTUDO_ARTEFATO: "1" })).toBe(false);
  });
});

describe("o relógio de reserva", () => {
  it("só tenta o que já pode: respeita a hora marcada, o limite de tentativas e o que está rodando", () => {
    expect(podeTentar(v(), T)).toBe(true);
    expect(podeTentar(v({ estado: "parcial", proximaEm: new Date(T + 1) }), T)).toBe(false);
    expect(podeTentar(v({ estado: "parcial", proximaEm: new Date(T - 1) }), T)).toBe(true);
    expect(podeTentar(v({ estado: "falhou", tentativas: 3 }), T)).toBe(false);
    expect(podeTentar(v({ estado: "feita" }), T)).toBe(false);
    expect(podeTentar(v({ estado: "rodando" }), T)).toBe(false);
    expect(podeTentar(v({ estado: "rodando", updatedAt: new Date(T - 31 * 60_000) }), T)).toBe(true);
  });
  it("retoma as abertas e traz os estudos antigos aos poucos, sem repetir lição que já tem registro", async () => {
    const abertas = [v({ id: "a", noId: "n1", estado: "falhou" }), v({ id: "b", noId: "n2", estado: "parcial", proximaEm: new Date(T + 9e6) })];
    const textos = [1, 2, 3, 4, 5].map((i) => ({ estudoId: "velho", noId: `l${i}`, chave: `ia:l${i}:texto` }));
    const db: VarreduraDb = {
      estudoVerificacao: { findMany: async ({ where }) => (where.estado ? abertas : [v({ estudoId: "velho", noId: "l1", estado: "feita" })]), upsert: async () => v(), update: async () => undefined },
      estudoArquivo: { findMany: async ({ skip }) => (skip ? [] : [...textos, { estudoId: "velho", noId: "x", chave: "ia:outra:texto" }]) },
    };
    const fila: string[] = [];
    const r = await varrer({ db, agora: () => T, enfileirar: async (j) => { fila.push(`${j.estudoId}:${j.noId}`); } });
    expect(r).toEqual({ retomadas: 1, antigas: 3 });
    expect(fila).toEqual(["e:n1", "velho:l2", "velho:l3", "velho:l4"]);
  });
});
