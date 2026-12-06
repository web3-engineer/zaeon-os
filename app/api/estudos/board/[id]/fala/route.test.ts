/** falar no board compartilhado: mensagem (balão) e voz — quem tem papel fala; caixa de voz só a própria */
import { beforeEach, describe, expect, it, vi } from "vitest";

const B = "b".repeat(24), U = "a".repeat(24), V = "c".repeat(24), X = "e".repeat(24);
const m = vi.hoisted(() => ({ userId: "a".repeat(24) as string | null, membros: [] as string[], triggers: [] as any[], criados: [] as any[] }));
vi.mock("@/lib/estudos/rota", () => ({
  entrarNoBoard: async () => (m.userId ? { userId: m.userId } : { response: new Response("{}", { status: 401 }) }),
  falhaBoard: (motivo: string) => new Response(JSON.stringify({ error: motivo }), { status: motivo === "not_found" ? 404 : 400 }),
}));
vi.mock("@/lib/agent/transcript", () => ({ resolveUserId: async () => m.userId }));
vi.mock("@/src/lib/ratelimit", () => ({ guard: async () => ({ ok: true }) }));
vi.mock("@/lib/estudos/board-server", () => ({
  boardDoUsuario: async (id: string, userId: string) => (id === B && m.membros.includes(userId) ? { id } : null),
  boardDoCanal: (c: string) => (/^presence-estudos-([a-f0-9]{24})$/.exec(c)?.[1] ?? null),
  canalBoard: (id: string) => `presence-estudos-${id}`,
}));
vi.mock("@/lib/collab/realtime", () => ({
  triggerSafe: async (...a: any[]) => { m.triggers.push(a); },
  getPusher: () => ({ authorizeChannel: (_s: string, ch: string, d?: unknown) => ({ auth: `ok:${ch}`, ...(d ? { channel_data: JSON.stringify(d) } : {}) }) }),
}));
vi.mock("@/lib/lounge3d/tipos", () => ({ corDoUsuario: () => "#fff" }));
vi.mock("@/src/lib/prisma", () => ({
  prisma: {
    boardMensagem: {
      create: async ({ data }: any) => { const r = { id: "m1", createdAt: new Date("2026-12-05T10:00:00Z"), ...data }; m.criados.push(r); return r; },
      findMany: async () => [...m.criados].reverse(),
    },
    user: { findUnique: async () => ({ name: "Ana", image: null }), findMany: async () => [{ id: "a".repeat(24), name: "Ana" }] },
  },
}));

import { GET as ler, POST as falar } from "./route";
import { POST as voz } from "../voz/route";
import { POST as sinal } from "../sinal/route";
import { POST as auth } from "../pusher-auth/route";

const ctx = { params: { id: B } };
const json = (b: unknown) => new Request("http://x", { method: "POST", body: JSON.stringify(b) });
const form = (channel: string) => new Request("http://x", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: `socket_id=1.2&channel_name=${channel}` });

beforeEach(() => { m.userId = U; m.membros = [U, V]; m.triggers = []; m.criados = []; });

describe("fala no board", () => {
  it("grava, avisa o board (evento fala) e quem chega lê o histórico", async () => {
    const r = await falar(json({ texto: "  oi Giulia  " }), ctx);
    expect(r.status).toBe(201);
    expect(m.triggers[0]).toEqual([`presence-estudos-${B}`, "fala", { id: "m1", userId: U, nome: "Ana", texto: "oi Giulia", em: "2026-12-05T10:00:00.000Z" }]);
    const h = await (await ler(new Request("http://x"), ctx)).json();
    expect(h.falas.map((f: any) => f.texto)).toEqual(["oi Giulia"]);
  });
  it("quem não está no board não fala nem lê; vazio é recusado", async () => {
    m.userId = X;
    expect((await falar(json({ texto: "oi" }), ctx)).status).toBe(404);
    expect((await ler(new Request("http://x"), ctx)).status).toBe(404);
    m.userId = U;
    expect((await falar(json({ texto: "   " }), ctx)).status).toBe(400);
    expect(m.triggers).toEqual([]);
  });
});

describe("voz no board", () => {
  it("aviso de voz com o userId da SESSÃO", async () => {
    await voz(json({ on: true, mic: false, userId: "hacker" }), ctx);
    expect(m.triggers[0]).toEqual([`presence-estudos-${B}`, "voz", { userId: U, on: true, mic: false, eco: false }]);
  });
  it("sinal: só entre duas pessoas do board, pra caixa de quem recebe", async () => {
    expect((await sinal(json({ to: V, data: [{ c: { candidate: "x" } }] }), ctx)).status).toBe(200);
    expect(m.triggers[0]).toEqual([`private-estudos-${B}-${V}`, "rtc", { from: U, data: [{ c: { candidate: "x" } }] }]);
    expect((await sinal(json({ to: X, data: [{ c: {} }] }), ctx)).status).toBe(404);
    expect((await sinal(json({ to: U, data: [{ c: {} }] }), ctx)).status).toBe(400);
  });
  it("pusher-auth: a minha caixa de voz passa; a de outra pessoa não", async () => {
    expect((await auth(form(`private-estudos-${B}-${U}`), ctx)).status).toBe(200);
    expect((await auth(form(`private-estudos-${B}-${V}`), ctx)).status).toBe(400);
    expect((await auth(form(`presence-estudos-${B}`), ctx)).status).toBe(200);
  });
});
