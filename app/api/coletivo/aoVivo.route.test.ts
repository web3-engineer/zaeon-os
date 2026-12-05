/** as rotas AO VIVO da sala: auth do Pusher (caixa de voz só a própria), aviso de voz e repasse do signaling */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const S = "5".repeat(24), U = "a".repeat(24), V = "b".repeat(24), X = "e".repeat(24), C = "c".repeat(24);
const m = vi.hoisted(() => ({ userId: "a".repeat(24) as string | null, triggers: [] as any[], sala: null as any }));
vi.mock("@/lib/estudos/rota", () => ({ entrarNoBoard: async () => (m.userId ? { userId: m.userId } : { response: new Response("{}", { status: 401 }) }) }));
vi.mock("@/lib/agent/transcript", () => ({ resolveUserId: async () => m.userId }));
vi.mock("@/src/lib/ratelimit", () => ({ guard: async () => ({ ok: true }) }));
vi.mock("@/src/lib/prisma", () => ({ prisma: { user: { findUnique: async () => ({ name: "Ana" }) } } }));
vi.mock("@/lib/coletivo/reais", () => ({ dbColetivo: () => ({}) }));
vi.mock("@/lib/coletivo/server", () => ({
  salaDoUsuario: async (_db: unknown, salaId: string, userId: string) => (m.sala && salaId === m.sala.id && [m.sala.ownerId, ...m.sala.membros].includes(userId) ? m.sala : null),
  participantesDa: (s: any) => [s.ownerId, ...s.membros],
}));
vi.mock("@/lib/collab/realtime", () => ({
  triggerSafe: async (...a: any[]) => { m.triggers.push(a); },
  getPusher: () => ({ authorizeChannel: (sock: string, ch: string, data?: unknown) => ({ auth: `ok:${ch}`, ...(data ? { channel_data: JSON.stringify(data) } : {}) }) }),
}));

import { POST as auth } from "./[id]/pusher-auth/route";
import { POST as voz } from "./[id]/voz/route";
import { POST as sinal } from "./[id]/sinal/route";

const ctx = { params: { id: S } };
const form = (channel: string) => new Request("http://x", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: `socket_id=1.2&channel_name=${channel}` });
const json = (b: unknown) => new Request("http://x", { method: "POST", body: JSON.stringify(b) });

beforeEach(() => {
  m.userId = U; m.triggers = []; m.sala = { id: S, ownerId: U, membros: [V], canalId: C };
  process.env.ESTUDO_COLETIVO = "1"; process.env.ESCRITORIO_COWORK = "1";
});
afterEach(() => { delete process.env.ESTUDO_COLETIVO; delete process.env.ESCRITORIO_COWORK; });

describe("pusher-auth da sala", () => {
  it("presença leva o nome; a minha caixa de voz e a conversa desta sala passam", async () => {
    const p = await (await auth(form(`presence-coletivo-${S}`), ctx)).json();
    expect(JSON.parse(p.channel_data)).toEqual({ user_id: U, user_info: { nome: "Ana" } });
    expect((await auth(form(`private-coletivo-${S}-${U}`), ctx)).status).toBe(200);
    expect((await auth(form(`private-canal-${C}`), ctx)).status).toBe(200);
  });
  it("a caixa de voz de OUTRA pessoa, outro canal ou quem não participa → 403", async () => {
    expect((await auth(form(`private-coletivo-${S}-${V}`), ctx)).status).toBe(403);
    expect((await auth(form(`private-canal-${"d".repeat(24)}`), ctx)).status).toBe(403);
    m.userId = X;
    expect((await auth(form(`presence-coletivo-${S}`), ctx)).status).toBe(403);
  });
});

describe("voz e sinal", () => {
  it("voz: avisa a presença com o userId da SESSÃO", async () => {
    await voz(json({ on: true, mic: true, userId: "hacker" }), ctx);
    expect(m.triggers[0]).toEqual([`presence-coletivo-${S}`, "voz", { userId: U, on: true, mic: true, eco: false }]);
  });
  it("sinal: repassa pra caixa de quem recebe, com o remetente da sessão", async () => {
    const r = await sinal(json({ to: V, data: [{ c: { candidate: "x" } }] }), ctx);
    expect(r.status).toBe(200);
    expect(m.triggers[0]).toEqual([`private-coletivo-${S}-${V}`, "rtc", { from: U, data: [{ c: { candidate: "x" } }] }]);
  });
  it("sinal pra quem não está na sala, pra si mesmo ou malformado → recusado, nada publicado", async () => {
    expect((await sinal(json({ to: X, data: [{ c: {} }] }), ctx)).status).toBe(404);
    expect((await sinal(json({ to: U, data: [{ c: {} }] }), ctx)).status).toBe(404);
    expect((await sinal(json({ to: V, data: "x" }), ctx)).status).toBe(400);
    expect(m.triggers).toEqual([]);
  });
  it("flag desligada → 404", async () => {
    delete process.env.ESTUDO_COLETIVO;
    expect((await sinal(json({ to: V, data: [{ c: {} }] }), ctx)).status).toBe(404);
    expect((await voz(json({ on: true }), ctx)).status).toBe(404);
  });
});
