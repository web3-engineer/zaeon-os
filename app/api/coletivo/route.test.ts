import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ userId: "u1" as string | null, s: {} as Record<string, any> }));
vi.mock("@/lib/estudos/rota", () => ({
  entrarNoBoard: async () => (m.userId ? { userId: m.userId } : { response: new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 }) }),
}));
vi.mock("@/lib/coletivo/reais", () => ({ dbColetivo: () => ({}), depsReais: () => ({}), efeitosReais: () => ({}), genReal: async () => null }));
vi.mock("@/lib/coletivo/quadro", () => ({ quadroDoTema: (...a: any[]) => m.s.quadroDoTema(...a) }));
vi.mock("@/lib/coletivo/server", () => Object.fromEntries(
  ["criarSala", "listarSalas", "lerSala", "removerMembro", "gerarLinkConvite", "entrarComConvite", "comecarTesteIndividual", "responderTesteIndividual", "acrescentarBloco", "blocosDaSala"]
    .map((k) => [k, (...a: any[]) => m.s[k](...a)]),
));

import { GET as listar, POST as criar } from "./route";
import { GET as ler } from "./[id]/route";
import { POST as entrar } from "./[id]/entrar/route";
import { POST as convite } from "./[id]/convite/route";
import { GET as quadro } from "./[id]/quadro/route";
import { POST as comecar } from "./[id]/teste/route";
import { POST as responder } from "./[id]/teste/[testeId]/route";

const req = (method: string, body?: unknown, url = "http://x/api/coletivo") => new Request(url, { method, body: body === undefined ? undefined : JSON.stringify(body) });
const ctx = { params: { id: "s1", testeId: "t1" } };

beforeEach(() => { m.userId = "u1"; m.s = {}; process.env.ESTUDO_COLETIVO = "1"; process.env.ESCRITORIO_COWORK = "1"; });
afterEach(() => { delete process.env.ESTUDO_COLETIVO; delete process.env.ESCRITORIO_COWORK; });

describe("/api/coletivo", () => {
  it("flag desligada: 404 em tudo, nada chamado", async () => {
    delete process.env.ESTUDO_COLETIVO;
    m.s.listarSalas = vi.fn();
    for (const r of [await listar(req("GET")), await criar(req("POST", {})), await ler(req("GET"), ctx), await comecar(req("POST", {}), ctx)]) expect(r.status).toBe(404);
    expect(m.s.listarSalas).not.toHaveBeenCalled();
  });
  it("sem sessão: 401", async () => {
    m.userId = null;
    expect((await listar(req("GET"))).status).toBe(401);
  });
  it("criar usa o dono da SESSÃO (ownerId do corpo é ignorado)", async () => {
    m.s.criarSala = vi.fn(async () => ({ ok: true, id: "s9" }));
    const r = await criar(req("POST", { titulo: "T", topico: "Cálculo", ownerId: "hacker" }));
    expect(r.status).toBe(201);
    expect(m.s.criarSala.mock.calls[0][1]).toEqual({ ownerId: "u1", titulo: "T", topico: "Cálculo" });
  });
  it("árvore indisponível → 503", async () => {
    m.s.criarSala = vi.fn(async () => ({ ok: false, reason: "arvore_indisponivel" }));
    expect((await criar(req("POST", { titulo: "T", topico: "x" }))).status).toBe(503);
  });
  it("sala de que não participo → 404", async () => {
    m.s.lerSala = vi.fn(async () => null);
    expect((await ler(req("GET"), ctx)).status).toBe(404);
  });
  it("convite inválido → 404; link só pro dono", async () => {
    m.s.entrarComConvite = vi.fn(async () => false);
    expect((await entrar(req("POST", { token: "x" }), ctx)).status).toBe(404);
    m.s.gerarLinkConvite = vi.fn(async () => null);
    expect((await convite(req("POST"), ctx)).status).toBe(404);
  });
  it("teste: travado 409, limite 429, modelo 503", async () => {
    for (const [reason, status] of [["travado", 409], ["limite", 429], ["modelo", 503]] as const) {
      m.s.comecarTesteIndividual = vi.fn(async () => ({ ok: false, reason }));
      expect((await comecar(req("POST", { nodeId: "n1" }), ctx)).status).toBe(status);
    }
    expect(m.s.comecarTesteIndividual.mock.calls[0][1]).toEqual({ salaId: "s1", userId: "u1", nodeId: "n1" });
  });
  it("responder devolve nota e comentário", async () => {
    m.s.responderTesteIndividual = vi.fn(async () => ({ ok: true, teste: { id: "t1" }, nota: 2, comentario: "boa" }));
    expect(await (await responder(req("POST", { resposta: "r" }), ctx)).json()).toEqual({ teste: { id: "t1" }, nota: 2, comentario: "boa" });
  });
  it("quadro de tema escondido (fora dos meus temas) → 404 e nada gerado", async () => {
    m.s.lerSala = vi.fn(async () => ({ id: "s1", topicSlug: "c", topico: "C", turma: [], eu: { temas: [{ id: "n1", title: "L", summary: "", prereqs: [] }], aFrente: 1 } }));
    m.s.quadroDoTema = vi.fn();
    expect((await quadro(req("GET", undefined, "http://x/api/coletivo/s1/quadro?nodeId=n2"), ctx)).status).toBe(404);
    expect(m.s.quadroDoTema).not.toHaveBeenCalled();
  });
});
