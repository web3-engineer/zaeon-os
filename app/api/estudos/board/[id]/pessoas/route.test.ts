/**
 * #919 item 5c: DELETE /api/estudos/board/:id/pessoas?userId= — só o dono tira uma pessoa; ninguém tira o dono.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const DONO = "a".repeat(24), OUTRA = "b".repeat(24), BOARD = "c".repeat(24);
const st = vi.hoisted(() => ({ userId: "a".repeat(24) as string | null, papel: "dono" as string | null, apagados: [] as unknown[] }));

vi.mock("@/lib/estudos/rota", async () => {
  const { NextResponse } = await import("next/server");
  return {
    entrarNoBoard: async () => (st.userId ? { userId: st.userId } : { response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) }),
    falhaBoard: (m: string) => NextResponse.json({ error: m }, { status: { not_found: 404, forbidden: 403, invalid: 400, conflict: 409 }[m] ?? 400 }),
  };
});
vi.mock("@/lib/estudos/board-server", () => ({ boardDoUsuario: async () => (st.papel ? { id: BOARD, papel: st.papel } : null) }));
vi.mock("@/lib/estudos/convites-board", () => ({ criarConviteBoard: vi.fn() }));
vi.mock("@/src/lib/prisma", () => ({ prisma: { cartolinaMembro: { deleteMany: async (q: unknown) => { st.apagados.push(q); return { count: 1 }; } } } }));

import { DELETE } from "./route";

const pedir = (userId: string) => DELETE(new Request(`http://x/api/estudos/board/${BOARD}/pessoas?userId=${userId}`, { method: "DELETE" }), { params: { id: BOARD } });

beforeEach(() => { st.userId = DONO; st.papel = "dono"; st.apagados = []; });

describe("#919 5c: tirar uma pessoa do board", () => {
  it("o dono tira a pessoa (apaga o membro deste board)", async () => {
    const r = await pedir(OUTRA);
    expect(r.status).toBe(200);
    expect(st.apagados).toEqual([{ where: { cartolinaId: BOARD, userId: OUTRA } }]);
  });

  it("quem não é dono (editor ou leitor) recebe 403 e nada é apagado", async () => {
    for (const papel of ["editor", "leitor"]) {
      st.papel = papel;
      expect((await pedir(OUTRA)).status).toBe(403);
    }
    expect(st.apagados).toEqual([]);
  });

  it("o dono não se tira", async () => {
    expect((await pedir(DONO)).status).toBe(400);
    expect(st.apagados).toEqual([]);
  });

  it("board que a pessoa não vê: 404; id inválido: 400; sem login: 401", async () => {
    st.papel = null;
    expect((await pedir(OUTRA)).status).toBe(404);
    st.papel = "dono";
    expect((await pedir("nao-e-id")).status).toBe(400);
    st.userId = null;
    expect((await pedir(OUTRA)).status).toBe(401);
    expect(st.apagados).toEqual([]);
  });
});
