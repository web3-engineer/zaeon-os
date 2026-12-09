import { describe, expect, it, vi } from "vitest";
import { enfileirarNaFilaEstudo, filaEstudoLigada, priorizarLicao, type FilaEstudo } from "./estudoGerar";

const job = (estado: string) => ({ getState: vi.fn(async () => estado), remove: vi.fn(async () => undefined), changePriority: vi.fn(async () => undefined) });
const fila = (j: ReturnType<typeof job> | null): FilaEstudo & { add: any } => ({ getJob: vi.fn(async () => j), add: vi.fn(async () => undefined) });

describe("fila estudo-gerar", () => {
  it("ligada só com ESTUDO_QUEUE=1 e REDIS_URL", () => {
    expect(filaEstudoLigada({ ESTUDO_QUEUE: "1", REDIS_URL: "redis://x" })).toBe(true);
    expect(filaEstudoLigada({ ESTUDO_QUEUE: "1" })).toBe(false);
  });
  it("jobId estgen_<e>_<n> sem ':', prioridade, 3 tentativas", async () => {
    const q = fila(null);
    await enfileirarNaFilaEstudo(q, "e1", "l1", 4);
    const [, data, opts] = q.add.mock.calls[0];
    expect(data).toEqual({ estudoId: "e1", noId: "l1" });
    expect(opts).toMatchObject({ jobId: "estgen_e1_l1", priority: 4, attempts: 3, backoff: { type: "exponential", delay: 20_000 } });
    expect(opts.jobId).not.toContain(":");
  });
  it("job esperando não é re-adicionado; job falho é removido e re-adicionado", async () => {
    const q = fila(job("waiting"));
    await enfileirarNaFilaEstudo(q, "e1", "l1", 1);
    expect(q.add).not.toHaveBeenCalled();
    const j = job("failed"); const q2 = fila(j);
    await enfileirarNaFilaEstudo(q2, "e1", "l1", 1);
    expect(j.remove).toHaveBeenCalled();
    expect(q2.add).toHaveBeenCalled();
  });
  it("priorizarLicao passa o job prioritized pra frente", async () => {
    const j = job("prioritized");
    expect(await priorizarLicao(fila(j), "e1", "l1")).toBe(true);
    expect(j.changePriority).toHaveBeenCalledWith({ priority: 0 });
  });
  it("priorizarLicao num job ativo ou inexistente não faz nada", async () => {
    const j = job("active");
    expect(await priorizarLicao(fila(j), "e1", "l1")).toBe(false);
    expect(j.changePriority).not.toHaveBeenCalled();
    expect(await priorizarLicao(fila(null), "e1", "l1")).toBe(false);
  });
});
