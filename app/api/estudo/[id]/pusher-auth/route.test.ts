import { beforeEach, describe, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ userId: "u1" as string | null, papel: null as unknown, pusher: null as null | { authorizeChannel: ReturnType<typeof vi.fn> } }));
vi.mock("@/src/lib/ratelimit", () => ({ guard: async () => ({ ok: true }) }));
vi.mock("@/lib/agent/transcript", () => ({ resolveUserId: async () => m.userId }));
vi.mock("@/lib/estudo/server", () => ({ prismaDb: async () => ({}), papelNoEstudo: async () => m.papel }));
vi.mock("@/src/lib/prisma", () => ({ prisma: { user: { findUnique: async () => ({ name: "Ana" }) } } }));
vi.mock("@/lib/collab/realtime", () => ({ getPusher: () => m.pusher }));

import { POST } from "./route";

const E = "a".repeat(24), OUTRO = "b".repeat(24);
const ctx = { params: { id: E } };
const req = (canal: string, socket = "123.456") => new Request(`http://x/api/estudo/${E}/pusher-auth`, {
  method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: `socket_id=${socket}&channel_name=${canal}`,
});
beforeEach(() => { m.userId = "u1"; m.papel = null; m.pusher = { authorizeChannel: vi.fn(() => ({ auth: "ok" })) }; process.env.ESTUDO_ARTEFATO = "1"; });

describe("POST /api/estudo/[id]/pusher-auth", () => {
  it("canal de outro estudo ou socket estranho: 400", async () => {
    m.papel = { papel: "editor" };
    expect((await POST(req(`presence-estudo-${OUTRO}`), ctx)).status).toBe(400);
    expect((await POST(req(`presence-estudos-${E}`), ctx)).status).toBe(400);
    expect((await POST(req(`presence-estudo-${E}`, "abc"), ctx)).status).toBe(400);
  });
  it("estranho: 404", async () => {
    expect((await POST(req(`presence-estudo-${E}`), ctx)).status).toBe(404);
  });
  it("sem Pusher: 503", async () => {
    m.papel = { papel: "leitor" }; m.pusher = null;
    expect((await POST(req(`presence-estudo-${E}`), ctx)).status).toBe(503);
  });
  it("membro: autoriza com o user_info só com o nome (sem foto)", async () => {
    m.papel = { papel: "leitor" };
    const r = await POST(req(`presence-estudo-${E}`), ctx);
    expect(r.status).toBe(200);
    expect(m.pusher!.authorizeChannel).toHaveBeenCalledWith("123.456", `presence-estudo-${E}`, { user_id: "u1", user_info: { nome: "Ana" } });
  });
});
