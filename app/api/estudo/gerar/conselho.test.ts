/** §8.4: com ESTUDO_CONSELHO=1 a rota responde ANTES de o conselho terminar; o conselho lançando não derruba a resposta. */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
const m = vi.hoisted(() => ({ iniciar: null as any, soltar: null as null | (() => void) }));
vi.mock("@/src/lib/ratelimit", () => ({ guard: async () => ({ ok: true }) }));
vi.mock("@/lib/agent/transcript", () => ({ resolveUserId: async () => "u1" }));
vi.mock("@/lib/estudo/server", () => ({ prismaDb: async () => ({ user: { findUnique: async () => ({ email: "a@b.c", role: null }) } }) }));
vi.mock("@/lib/estudo/gerador/criar", () => ({ reservarGeracao: async () => "uso1", liberarGeracao: async () => undefined, criarEstudoGerado: async () => ({ id: "e1", ordem: ["l1"] }), limiteDiario: () => 2 }));
vi.mock("@/lib/estudo/gerador/esqueleto", () => ({ gerarEsqueleto: async () => ({ titulo: "API", fases: [], partes: [], tarefas: [] }) }));
vi.mock("@/lib/estudo/gerador/dominio", () => ({ detectarDominio: async () => "codigo" }));
vi.mock("@/lib/queue/estudoGerar", () => ({ enfileirarGeracao: async () => "fila" }));
vi.mock("@/lib/conselho/orquestrador", () => ({ iniciarConselho: (...a: any[]) => m.iniciar(...a) }));
import { POST } from "./route";

const req = () => new Request("http://x/api/estudo/gerar", { method: "POST", body: JSON.stringify({ tema: "API de pagamentos" }) });
beforeEach(() => { Object.assign(process.env, { ESTUDO_ARTEFATO: "1", ESTUDO_GERADOR: "1", ESTUDO_CONSELHO: "1" }); });
afterEach(() => { for (const k of ["ESTUDO_ARTEFATO", "ESTUDO_GERADOR", "ESTUDO_CONSELHO"]) delete process.env[k]; });

describe("POST /api/estudo/gerar × conselho", () => {
  it("responde 200 enquanto o conselho ainda não terminou (não espera)", async () => {
    let terminou = false;
    m.iniciar = vi.fn(() => new Promise<string>((ok) => { m.soltar = () => { terminou = true; ok("enfileirado"); }; }));
    const r = await POST(req());
    expect(r.status).toBe(200); expect(await r.json()).toMatchObject({ ok: true, id: "e1" });
    expect(m.iniciar).toHaveBeenCalledWith("e1"); expect(terminou).toBe(false);
    m.soltar!();
  });
  it("o conselho lança → a rota ainda responde 200", async () => {
    const aviso = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    m.iniciar = vi.fn(async () => { throw new Error("redis fora"); });
    const r = await POST(req());
    expect(r.status).toBe(200);
    await new Promise((ok) => setTimeout(ok, 5));
    expect(aviso).toHaveBeenCalledWith("[conselho] não iniciou:", "e1", "redis fora");
    aviso.mockRestore();
  });
});
