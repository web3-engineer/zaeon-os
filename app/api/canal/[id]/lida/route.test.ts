/**
 * POST/GET /api/canal/[id]/lida (Mensagens P1): cursor de leitura. Só anda pra frente; o recibo (EV_LIDA) só vai
 * nas conversas privadas entre duas pessoas (dmCom) — nunca em grupo nem na conversa com agente.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const A = "a".repeat(24), B = "b".repeat(24), C = "c".repeat(24), CANAL = "d".repeat(24);
const state: { canal: any; user: any; leituras: any[]; publicados: any[] } = { canal: null, user: null, leituras: [], publicados: [] };

vi.mock("@/lib/canal/server", () => ({
  isObjectId: (v: unknown) => typeof v === "string" && /^[a-f0-9]{24}$/i.test(v),
  sessaoUsuario: async () => state.user,
  prisma: {
    canal: { findUnique: async ({ where }: any) => (where.id === state.canal?.id ? state.canal : null) },
    canalLeitura: {
      findUnique: async ({ where }: any) => state.leituras.find((l) => l.canalId === where.canalId_userId.canalId && l.userId === where.canalId_userId.userId) ?? null,
      findMany: async ({ where }: any) => state.leituras.filter((l) => l.canalId === where.canalId),
      upsert: async ({ where, create, update }: any) => {
        const k = where.canalId_userId;
        const l = state.leituras.find((x) => x.canalId === k.canalId && x.userId === k.userId);
        if (l) { Object.assign(l, update); return l; }
        state.leituras.push({ ...create }); return create;
      },
    },
  },
}));
vi.mock("@/lib/canal/realtime", async () => {
  const real = await vi.importActual<typeof import("@/lib/canal/realtime")>("@/lib/canal/realtime");
  return { ...real, publicarPusher: async (c: string, ev: string, p: unknown) => { state.publicados.push([c, ev, p]); } };
});

import { GET, POST } from "./route";

const ctx = { params: { id: CANAL } };
const post = () => POST(new Request("http://x", { method: "POST" }), ctx);
const user = (id: string) => ({ id, name: "N", image: null, email: "e@x", role: null });
const dm = { id: CANAL, ownerId: A, acesso: "privado", membros: [], agentes: [], dmCom: B, dmAgente: null };

beforeEach(() => { vi.stubEnv("MENSAGENS", "1"); state.leituras = []; state.publicados = []; state.canal = { ...dm }; state.user = user(A); });
afterEach(() => vi.unstubAllEnvs());

describe("/api/canal/[id]/lida", () => {
  it("flag desligada → 404", async () => {
    vi.stubEnv("MENSAGENS", "0");
    expect((await post()).status).toBe(404);
  });
  it("anônimo 401; quem não lê o canal 403", async () => {
    state.user = null;
    expect((await post()).status).toBe(401);
    state.user = user(C);
    expect((await post()).status).toBe(403);
  });
  it("grava o cursor e avisa o outro lado na conversa privada", async () => {
    const r = await post();
    expect(r.status).toBe(200);
    expect(state.leituras).toHaveLength(1);
    expect(state.publicados.map((p) => p[1])).toEqual(["lida"]);
    expect(state.publicados[0]![2]).toMatchObject({ userId: A });
  });
  it("um lidoAte mais antigo nunca sobrescreve um mais novo", async () => {
    const futuro = new Date(Date.now() + 60_000);
    state.leituras = [{ canalId: CANAL, userId: A, lidoAte: futuro }];
    const j = await (await post()).json();
    expect(new Date(j.lidoAte).getTime()).toBe(futuro.getTime());
    expect(state.leituras[0].lidoAte.getTime()).toBe(futuro.getTime());
  });
  it("grupo e conversa com agente: grava, mas não publica recibo", async () => {
    state.canal = { ...dm, dmCom: null, acesso: "turma", membros: [B] };
    await post();
    state.canal = { ...dm, dmCom: null, agentes: ["aura"], dmAgente: "aura" };
    await post();
    expect(state.publicados).toHaveLength(0);
  });
  it("GET devolve as leituras dos OUTROS só na conversa privada", async () => {
    state.leituras = [{ canalId: CANAL, userId: A, lidoAte: new Date("2026-11-28T10:00:00Z") }, { canalId: CANAL, userId: B, lidoAte: new Date("2026-11-28T11:00:00Z") }];
    const j = await (await GET(new Request("http://x"), ctx)).json();
    expect(j.leituras).toEqual([{ userId: B, lidoAte: "2026-11-28T11:00:00.000Z" }]);
    state.canal = { ...dm, dmCom: null, acesso: "turma", membros: [B] };
    expect((await (await GET(new Request("http://x"), ctx)).json()).leituras).toEqual([]);
  });
});
