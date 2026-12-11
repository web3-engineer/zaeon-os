import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mundo, E1, DONO, EDITOR, LEITOR, ESTRANHO } from "@/lib/conselho/fakes";
import { montar } from "@/lib/conselho/orquestrador";

const m = vi.hoisted(() => ({ userId: null as string | null, w: null as any, retomadas: 0, avancos: [] as any[] }));
vi.mock("@/src/lib/ratelimit", () => ({ guard: async () => ({ ok: true }) }));
vi.mock("@/lib/agent/transcript", () => ({ resolveUserId: async () => m.userId }));
vi.mock("@/lib/conselho/server", async (orig) => ({ ...(await orig<typeof import("@/lib/conselho/server")>()), prismaConselho: async () => m.w.db }));
vi.mock("@/lib/conselho/deps.server", () => ({ depsReais: async () => m.w.deps }));
vi.mock("@/lib/agents/roster", () => ({ rosterBase: () => [{ agentKey: "zaeon", nome: "Zaeon", avatarPadrao: "/z.png" }, { agentKey: "nina", nome: "Nina", avatarPadrao: null }] }));

import { GET, POST } from "./route";
import { GET as GET_NO } from "./no/[noId]/route";

const url = `http://x/api/estudo/${E1}/conselho`;
const get = () => GET(new Request(url), { params: { id: E1 } });
const post = (body: unknown, origin?: string) => POST(new Request(url, { method: "POST", body: JSON.stringify(body), headers: origin ? { origin } : {} }), { params: { id: E1 } });
const tick = () => new Promise((r) => setTimeout(r, 20));

beforeEach(async () => {
  process.env.ESTUDO_ARTEFATO = "1"; process.env.ESTUDO_CONSELHO = "1";
  m.w = mundo(); await montar(m.w.deps, E1); await m.w.rodarFila();
  m.userId = DONO;
});
afterEach(() => { delete process.env.ESTUDO_ARTEFATO; delete process.env.ESTUDO_CONSELHO; });

describe("T-ROT: /api/estudo/[id]/conselho", () => {
  it("flag desligada: 404 em tudo, sem tocar no banco", async () => {
    delete process.env.ESTUDO_CONSELHO;
    const antes = m.w.db._escritas.length;
    expect((await get()).status).toBe(404);
    expect((await post({ veto: { noId: m.w.db._t.nos[0].id, motivo: "não cabe no semestre" } })).status).toBe(404);
    expect((await GET_NO(new Request(url + "/no/x"), { params: { id: E1, noId: m.w.db._t.nos[0].id } })).status).toBe(404);
    expect(m.w.db._escritas.length).toBe(antes);
  });
  it("sem sessão: 401; quem não é do estudo: 404 (IDOR)", async () => {
    m.userId = null; expect((await get()).status).toBe(401);
    m.userId = ESTRANHO; expect((await get()).status).toBe(404);
    expect((await GET_NO(new Request(url), { params: { id: E1, noId: m.w.db._t.nos[0].id } })).status).toBe(404);
  });
  it("GET: Ficha, quem senta (com rótulo do papel) e os nós; o leitor também vê", async () => {
    m.userId = LEITOR;
    const j = await (await get()).json();
    expect(j.papel).toBe("leitor");
    expect(j.conselho.pi).toEqual({ agentKey: "zaeon", nome: "Zaeon", avatar: "/z.png" });
    expect(j.conselho.membros[0]).toMatchObject({ agentKey: "nina", nome: "Nina", papel: "estrategista_produto" });
    expect(j.conselho.membros[0].rotulo).toBeTruthy();
    expect(j.conselho.ficha.pratico.problema).toBe("Falta transporte");
    expect(j.nos.map((n: any) => [n.nivel, n.estado])).toEqual([[1, "decidido"], [2, "decidido"], [3, "decidido"]]);
    expect(JSON.stringify(j)).not.toContain("PERSONA("); // o system dos agentes não vaza
  });
  it("GET do nó: falas inteiras; noId torto = 400", async () => {
    const noId = m.w.db._t.nos[0].id;
    const j = await (await GET_NO(new Request(`${url}/no/${noId}?pular=0`), { params: { id: E1, noId } })).json();
    expect(j.falas).toHaveLength(9); expect(j.falas[0].quem).toBe("zaeon");
    expect((await GET_NO(new Request(url), { params: { id: E1, noId: "torto" } })).status).toBe(400);
  });
  it("POST veto: outra origem 403; corpo torto 400; editor 403; dono reabre o MESMO nível", async () => {
    const noId = m.w.db._t.nos[1].id;
    expect((await post({ veto: { noId, motivo: "não cabe no semestre" } }, "https://mal.com")).status).toBe(403);
    expect((await post({ veto: { noId } })).status).toBe(400);
    expect((await post({ nada: 1 })).status).toBe(400);
    m.userId = EDITOR;
    expect((await post({ veto: { noId, motivo: "não cabe no semestre" } })).status).toBe(403);
    m.userId = DONO;
    const r = await post({ veto: { noId, motivo: "não cabe no semestre" } });
    expect(r.status).toBe(200); expect(await r.json()).toEqual({ ok: true, ciclo: 1, nivel: 2 });
    await tick();
    expect(m.w.fila).toEqual([{ estudoId: E1, tipo: "no", ciclo: 1, nivel: 2 }]);
  });
});
