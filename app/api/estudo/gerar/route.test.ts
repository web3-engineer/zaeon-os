import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { ErroGerador } from "@/lib/estudo/gerador/modelo";
const m = vi.hoisted(() => ({ userId: "u1" as string | null, usuario: null as any, f: {} as Record<string, any> }));
vi.mock("@/src/lib/ratelimit", () => ({ guard: async () => ({ ok: true }) }));
vi.mock("@/lib/agent/transcript", () => ({ resolveUserId: async () => m.userId }));
vi.mock("@/lib/estudo/server", () => ({ prismaDb: async () => ({ user: { findUnique: async () => m.usuario } }) }));
vi.mock("@/lib/estudo/gerador/criar", () => Object.fromEntries(["reservarGeracao", "liberarGeracao", "criarEstudoGerado", "limiteDiario"].map((k) => [k, (...a: any[]) => m.f[k](...a)])));
vi.mock("@/lib/estudo/gerador/esqueleto", () => ({ gerarEsqueleto: (...a: any[]) => m.f.gerarEsqueleto(...a) }));
vi.mock("@/lib/estudo/gerador/dominio", () => ({ detectarDominio: (...a: any[]) => m.f.detectarDominio(...a) }));
vi.mock("@/lib/queue/estudoGerar", () => ({ enfileirarGeracao: (...a: any[]) => m.f.enfileirarGeracao(...a) }));

import { POST } from "./route";

const req = (body: unknown, origin?: string) => new Request("http://x/api/estudo/gerar", { method: "POST", body: JSON.stringify(body), headers: origin ? { origin } : {} });
const ESQ = { titulo: "API de pagamentos", fases: [], partes: [], tarefas: [] };

beforeEach(() => {
  m.userId = "u1"; m.usuario = { email: "a@b.c", role: null };
  process.env.ESTUDO_ARTEFATO = "1"; process.env.ESTUDO_GERADOR = "1";
  m.f = {
    reservarGeracao: vi.fn(async () => "uso1"), liberarGeracao: vi.fn(async () => undefined), limiteDiario: () => 2,
    criarEstudoGerado: vi.fn(async () => ({ id: "e1", ordem: ["l1", "l2"] })),
    gerarEsqueleto: vi.fn(async () => ESQ), detectarDominio: vi.fn(async () => "saude"),
    enfileirarGeracao: vi.fn(async () => "fila"),
  };
});
afterEach(() => { delete process.env.ESTUDO_ARTEFATO; delete process.env.ESTUDO_GERADOR; });

describe("POST /api/estudo/gerar", () => {
  it("flag do gerador desligada: 404 e nada roda", async () => {
    delete process.env.ESTUDO_GERADOR;
    expect((await POST(req({ tema: "API" }))).status).toBe(404);
    expect(m.f.reservarGeracao).not.toHaveBeenCalled();
  });
  it("sem sessão: 401", async () => {
    m.userId = null;
    expect((await POST(req({ tema: "API de pagamentos" }))).status).toBe(401);
  });
  it("outra origem: 403", async () => {
    expect((await POST(req({ tema: "API de pagamentos" }, "https://mal.com"))).status).toBe(403);
  });
  it("tema curto ou longo demais: 400", async () => {
    expect((await POST(req({ tema: "ab" }))).status).toBe(400);
    expect((await POST(req({ tema: "x".repeat(201) }))).status).toBe(400);
    expect(m.f.reservarGeracao).not.toHaveBeenCalled();
  });
  it("passou do limite: 429 com a mensagem, sem chamar o modelo", async () => {
    m.f.reservarGeracao = vi.fn(async () => null);
    const r = await POST(req({ tema: "API de pagamentos" }));
    expect(r.status).toBe(429);
    expect(await r.json()).toEqual({ error: "Você já gerou 2 estudos hoje." });
    expect(m.f.gerarEsqueleto).not.toHaveBeenCalled();
  });
  it("super-admin reserva sem limite", async () => {
    m.usuario = { email: "x@y.z", role: "super_admin" };
    await POST(req({ tema: "API de pagamentos" }));
    expect(m.f.reservarGeracao.mock.calls[0][2]).toBe(true);
  });
  it("o modelo falhou: 503, nada criado e a vaga devolvida", async () => {
    m.f.gerarEsqueleto = vi.fn(async () => { throw new ErroGerador("modelo"); });
    const r = await POST(req({ tema: "API de pagamentos" }));
    expect(r.status).toBe(503);
    expect(await r.json()).toEqual({ error: "Não deu para gerar o estudo agora. Tente de novo." });
    expect(m.f.criarEstudoGerado).not.toHaveBeenCalled();
    expect(m.f.liberarGeracao).toHaveBeenCalledWith(expect.anything(), "uso1");
  });
  it("ok com domínio escolhido: cria, enfileira a ordem e devolve id/domínio/título", async () => {
    const r = await POST(req({ tema: "  API de pagamentos  ", dominio: "codigo" }));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true, id: "e1", dominio: "codigo", titulo: "API de pagamentos" });
    expect(m.f.detectarDominio).not.toHaveBeenCalled();
    expect(m.f.gerarEsqueleto).toHaveBeenCalledWith("API de pagamentos", "codigo", { userId: "u1" });
    expect(m.f.criarEstudoGerado.mock.calls[0][1]).toMatchObject({ userId: "u1", tema: "API de pagamentos", dominio: "codigo", usoId: "uso1" });
    expect(m.f.enfileirarGeracao).toHaveBeenCalledWith("e1", ["l1", "l2"]);
  });
  it("domínio inválido ou ausente: detecta", async () => {
    const r = await POST(req({ tema: "Anatomia do crânio", dominio: "xyz" }));
    expect((await r.json()).dominio).toBe("saude");
    expect(m.f.detectarDominio).toHaveBeenCalledWith("Anatomia do crânio");
  });
});
