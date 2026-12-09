import { beforeEach, describe, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ userId: "u1" as string | null, papel: null as null | { estudo: { ownerId: string }; papel: string }, membros: [] as any[], usuarios: [] as any[] }));
vi.mock("@/src/lib/ratelimit", () => ({ guard: async () => ({ ok: true }) }));
vi.mock("@/lib/agent/transcript", () => ({ resolveUserId: async () => m.userId }));
vi.mock("@/lib/estudo/server", () => ({ prismaDb: async () => ({}), papelNoEstudo: async () => m.papel }));
vi.mock("@/src/lib/prisma", () => ({ prisma: { estudoMembro: { findMany: async () => m.membros }, user: { findMany: async () => m.usuarios } } }));

import { GET } from "./route";

const req = () => new Request("http://x/api/estudo/e1/gente");
const ctx = { params: { id: "e1" } };
beforeEach(() => { m.userId = "u1"; m.papel = null; m.membros = []; m.usuarios = []; process.env.ESTUDO_ARTEFATO = "1"; });

describe("GET /api/estudo/[id]/gente", () => {
  it("flag off: 404; sem sessão: 401", async () => {
    delete process.env.ESTUDO_ARTEFATO;
    expect((await GET(req(), ctx)).status).toBe(404);
    process.env.ESTUDO_ARTEFATO = "1"; m.userId = null;
    expect((await GET(req(), ctx)).status).toBe(401);
  });
  it("estranho: 404", async () => {
    expect((await GET(req(), ctx)).status).toBe(404);
  });
  it("membro (até leitor) vê o dono e os membros, com foto, e quem é ele", async () => {
    m.papel = { estudo: { ownerId: "d" }, papel: "leitor" };
    m.membros = [{ userId: "u1", papel: "leitor" }, { userId: "g", papel: "editor" }];
    m.usuarios = [{ id: "d", name: "Don", image: "d.png" }, { id: "u1", name: "Ana", image: null }, { id: "g", name: "Giulia", image: "g.png" }];
    const r = await GET(req(), ctx);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({
      eu: "u1",
      gente: [
        { userId: "d", nome: "Don", imagem: "d.png", papel: "dono" },
        { userId: "u1", nome: "Ana", imagem: null, papel: "leitor" },
        { userId: "g", nome: "Giulia", imagem: "g.png", papel: "editor" },
      ],
    });
  });
});
