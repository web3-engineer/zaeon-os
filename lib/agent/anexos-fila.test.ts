import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { anexosDaFila, anexosParaFila, MAX_CHARS_NA_FILA } from "@/lib/agent/anexos-fila";
import type { AnexoDoTurno } from "@/lib/agent/anexos";

const H = "a".repeat(64);
const grande: AnexoDoTurno = { id: "a2", nome: "tese", tipo: "application/pdf", texto: "x".repeat(MAX_CHARS_NA_FILA + 1), hash: H };
const pequeno: AnexoDoTurno = { id: "a1", nome: "nota", tipo: "application/pdf", texto: "curto", hash: H };
const cache = (tem: boolean, dono = "u1") => ({
  estaNoDisco: async (_h: string, u?: string | null) => tem && u === dono,
  get: async (_h: string, u?: string | null) => (tem && u === dono ? [{ ...grande, id: "a1", nome: "original" }] : null),
});

describe("anexo na fila do chat (o Redis tem 768 MB e, cheio, para todas as filas)", () => {
  it("com a pasta compartilhada, vai só a referência — e volta inteiro, com o id e o nome do turno", async () => {
    const job = await anexosParaFila([grande], "u1", { cache: cache(true), compartilhada: true });
    expect(JSON.stringify(job).length).toBeLessThan(300);
    const { anexos, naoLidos } = await anexosDaFila(job!, "u1", { cache: cache(true) });
    expect(anexos).toEqual([grande]);
    expect(naoLidos).toEqual([]);
  });

  it("sem pasta compartilhada: o pequeno vai inteiro, o grande não entra na fila (roda inline)", async () => {
    expect(await anexosParaFila([pequeno], "u1", { cache: cache(true), compartilhada: false })).toEqual([pequeno]);
    expect(await anexosParaFila([grande], "u1", { cache: cache(true), compartilhada: false })).toBeNull();
    expect(await anexosParaFila([grande], "u1", { cache: cache(false), compartilhada: true })).toBeNull();
    expect(await anexosParaFila([], "u1")).toEqual([]);
  });

  it("referência que venceu, ou de OUTRA pessoa: não entrega nada e diz o nome", async () => {
    const job = await anexosParaFila([grande], "u1", { cache: cache(true), compartilhada: true });
    expect(await anexosDaFila(job!, "u1", { cache: cache(false) })).toEqual({ anexos: [], naoLidos: ["tese"] });
    expect(await anexosDaFila(job!, "u2", { cache: cache(true) })).toEqual({ anexos: [], naoLidos: ["tese"] });
  });

  it("produção: web e worker montam o MESMO volume, e a imagem tem o pdftoppm", () => {
    const yml = readFileSync("docker-compose.beta.yml", "utf8");
    const servico = (n: string) => new RegExp(`\\n  ${n}:\\n([\\s\\S]*?)\\n  (?:[a-z-]+:|# ──)`).exec(yml)![1]!;
    for (const n of ["web", "worker"]) {
      expect(servico(n), n).toContain("ANEXOS_CACHE_DIR: /app/.anexos-cache");
      expect(servico(n), n).toContain("anexos_cache:/app/.anexos-cache");
    }
    const docker = readFileSync("Dockerfile", "utf8");
    expect(docker).toMatch(/apt-get install[^\n]*poppler-utils/);
    expect(docker).toContain("chown zaeon:zaeon /app/.anexos-cache");
  });
});
