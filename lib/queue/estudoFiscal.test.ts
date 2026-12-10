import { describe, expect, it, vi } from "vitest";
import { dbEmMemoria } from "@/lib/estudo/tarefas/memoria";
import { enfileirarNaFilaFiscal, idDoJobFiscal, julgarInline, type FilaFiscal } from "./estudoFiscal";

const job = (estado: string) => ({ getState: vi.fn(async () => estado), remove: vi.fn(async () => undefined) });
const fila = (j: ReturnType<typeof job> | null): FilaFiscal & { add: any } => ({ getJob: vi.fn(async () => j), add: vi.fn(async () => undefined) });

describe("fila estudo-fiscal", () => {
  it("um job por entrega: estfis_<tarefa>_<entregaEm>, sem ':', 3 tentativas", async () => {
    const q = fila(null);
    await enfileirarNaFilaFiscal(q, "t1", 42);
    const [, data, opts] = q.add.mock.calls[0];
    expect(data).toEqual({ tarefaId: "t1", entregaEm: 42 });
    expect(opts).toMatchObject({ jobId: "estfis_t1_42", attempts: 3, backoff: { type: "exponential", delay: 20_000 } });
    expect(idDoJobFiscal("t1", 42)).not.toContain(":");
  });
  it("a mesma entrega na fila não entra de novo; job concluído é trocado", async () => {
    const q = fila(job("waiting"));
    await enfileirarNaFilaFiscal(q, "t1", 42);
    expect(q.add).not.toHaveBeenCalled();
    const j = job("completed"); const q2 = fila(j);
    await enfileirarNaFilaFiscal(q2, "t1", 42);
    expect(j.remove).toHaveBeenCalled();
    expect(q2.add).toHaveBeenCalled();
  });
});

describe("julgarInline (sem fila)", () => {
  it("tenta 3 vezes (20 s, 40 s) e então manda pro dono", async () => {
    const julgar = await import("@/lib/estudo/fiscal/julgar");
    const proc = vi.spyOn(julgar, "processarEntrega").mockRejectedValue(new Error("rede"));
    const desistir = vi.spyOn(julgar, "desistirDaEntrega").mockResolvedValue(undefined);
    const esperas: number[] = [];
    const db = dbEmMemoria();
    await julgarInline("t1", 42, { db, esperar: async (ms) => { esperas.push(ms); } });
    expect(proc).toHaveBeenCalledTimes(3);
    expect(esperas).toEqual([20_000, 40_000]);
    expect(desistir).toHaveBeenCalledWith(db, "t1", 42);
    proc.mockRestore(); desistir.mockRestore();
  });
});
