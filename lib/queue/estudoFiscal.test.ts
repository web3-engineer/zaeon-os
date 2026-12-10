import { describe, expect, it, vi } from "vitest";
import { enfileirarNaFilaFiscal, idDoJobFiscal, type FilaFiscal } from "./estudoFiscal";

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
