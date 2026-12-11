import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { dbEmMemoria } from "@/lib/estudo/tarefas/memoria";

const m = vi.hoisted(() => ({ userId: "a".repeat(24) as string | null, db: null as any, fiscal: vi.fn(), trigger: vi.fn() }));
vi.mock("@/src/lib/ratelimit", () => ({ guard: async () => ({ ok: true }) }));
vi.mock("@/lib/agent/transcript", () => ({ resolveUserId: async () => m.userId }));
vi.mock("@/lib/estudo/server", async (orig) => ({ ...(await orig<object>()), prismaDb: async () => m.db }));
vi.mock("@/lib/queue/estudoFiscal", () => ({ enfileirarFiscal: (...a: unknown[]) => m.fiscal(...a) }));
vi.mock("@/lib/collab/realtime", () => ({ triggerSafe: (...a: unknown[]) => m.trigger(...a) }));

import { GET, POST } from "./route";
import { GET as SCORE } from "../score/route";

const DONO = "d".repeat(24), ANA = "a".repeat(24), LEO = "c".repeat(24), E = "e".repeat(24);
const ctx = { params: { id: E } };
const get = () => new Request(`http://x/api/estudo/${E}/tarefas`);
const post = (body: unknown, origin?: string) => new Request(`http://x/api/estudo/${E}/tarefas`, { method: "POST", body: JSON.stringify(body), headers: origin ? { origin } : {} });

beforeEach(() => {
  m.userId = ANA; m.fiscal = vi.fn(async () => "fila"); m.trigger = vi.fn(async () => undefined);
  m.db = dbEmMemoria({
    estudos: [{ id: E, ownerId: DONO, titulo: "Robô", arvore: [], coletivo: true, mapa: { tarefas: [{ titulo: "Montar o chassi", criterio: "foto", tipoProva: "foto_video", peso: 2 }, { titulo: "Entrega final", tipoProva: "foto_video", peso: 3 }] } }],
    membros: [{ estudoId: E, userId: ANA, papel: "editor" }, { estudoId: E, userId: LEO, papel: "leitor" }],
  });
  process.env.ESTUDO_ARTEFATO = "1"; process.env.ESTUDO_GERADOR = "1";
});
afterEach(() => { delete process.env.ESTUDO_ARTEFATO; delete process.env.ESTUDO_GERADOR; });

async function idDa(i: number) { const r = await (await GET(get(), ctx)).json(); return r.tarefas[i].id as string; }

describe("/api/estudo/[id]/tarefas", () => {
  it("flag do gerador desligada: 404 nas três", async () => {
    delete process.env.ESTUDO_GERADOR;
    expect((await GET(get(), ctx)).status).toBe(404);
    expect((await POST(post({ acao: "pegar", tarefaId: "x" }), ctx)).status).toBe(404);
    expect((await SCORE(get(), ctx)).status).toBe(404);
  });
  it("sem sessão: 401; quem não é do estudo: 404", async () => {
    m.userId = null;
    expect((await GET(get(), ctx)).status).toBe(401);
    m.userId = "f".repeat(24);
    expect((await GET(get(), ctx)).status).toBe(404);
  });
  it("GET lista as tarefas sem expor nada além do estudo, com papel e eu", async () => {
    const r = await (await GET(get(), ctx)).json();
    expect(r).toMatchObject({ papel: "editor", eu: ANA });
    expect(r.tarefas.map((t: any) => [t.titulo, t.estado, t.final])).toEqual([["Montar o chassi", "aberta", false], ["Entrega final", "aberta", true]]);
  });
  it("POST de outra origem: 403", async () => {
    expect((await POST(post({ acao: "pegar", tarefaId: await idDa(0) }, "https://malvado.com"), ctx)).status).toBe(403);
  });
  it("leitor não pega: 403", async () => {
    const id = await idDa(0);
    m.userId = LEO;
    expect((await POST(post({ acao: "pegar", tarefaId: id }), ctx)).status).toBe(403);
  });
  it("pegar duas vezes: 409 com recado; avisa a sala", async () => {
    const id = await idDa(0);
    expect((await POST(post({ acao: "pegar", tarefaId: id }), ctx)).status).toBe(200);
    expect(m.trigger).toHaveBeenCalledWith(`presence-estudo-${E}`, "tarefas", { tarefaId: id, estado: "pega" });
    const r = await POST(post({ acao: "pegar", tarefaId: id }), ctx);
    expect(r.status).toBe(409);
    expect((await r.json()).error).toContain("pegou");
  });
  it("entregar com link da rede interna: 400 e nada vai pro Fiscal", async () => {
    const id = await idDa(0);
    await POST(post({ acao: "pegar", tarefaId: id }), ctx);
    expect((await POST(post({ acao: "entregar", tarefaId: id, prova: { links: ["http://169.254.169.254/latest"], texto: "" } }), ctx)).status).toBe(400);
    expect(m.fiscal).not.toHaveBeenCalled();
  });
  it("entregar ok: manda pro Fiscal com o carimbo da entrega", async () => {
    const id = await idDa(0);
    await POST(post({ acao: "pegar", tarefaId: id }), ctx);
    const r = await POST(post({ acao: "entregar", tarefaId: id, prova: { links: ["https://youtu.be/x"], texto: "o chassi" } }), ctx);
    expect(r.status).toBe(200);
    const { tarefa } = await r.json();
    expect(tarefa.estado).toBe("entregue");
    expect(m.fiscal).toHaveBeenCalledWith(id, tarefa.prova.em);
  });
  it("julgar: só o dono; ação desconhecida: 400", async () => {
    const id = await idDa(0);
    await POST(post({ acao: "pegar", tarefaId: id }), ctx);
    await POST(post({ acao: "entregar", tarefaId: id, prova: { links: ["https://youtu.be/x"], texto: "" } }), ctx);
    expect((await POST(post({ acao: "julgar", tarefaId: id, decisao: "provada" }), ctx)).status).toBe(403);
    m.userId = DONO;
    expect((await POST(post({ acao: "voar", tarefaId: id }), ctx)).status).toBe(400);
    expect((await POST(post({ acao: "julgar", tarefaId: id, decisao: "provada" }), ctx)).status).toBe(409); // ainda com o Fiscal
    m.db._tarefas.find((t: { id: string }) => t.id === id)!.estado = "aguardando"; // o Fiscal mandou pro dono
    const r = await POST(post({ acao: "julgar", tarefaId: id, decisao: "provada" }), ctx);
    expect((await r.json()).tarefa.estado).toBe("provada");
    const s = await (await SCORE(get(), ctx)).json();
    expect(s.placar).toEqual([expect.objectContaining({ userId: ANA, pontos: 20, provadas: 1 })]);
  });
});
