/** #1026 (item 9) — POST /api/mensagens/saiu */
import { beforeEach, expect, it, vi } from "vitest";
const st: any = {};
vi.mock("@/lib/estudo/rota", () => ({ mesmaOrigem: () => st.origemOk }));
vi.mock("@/lib/mensagens/flags", () => ({ exigirMensagens: () => st.off }));
vi.mock("@/lib/canal/server", () => ({ sessaoUsuario: async () => st.user, prisma: { user: { updateMany: async (a: any) => { st.gravou.push(a); } } } }));
import { POST } from "./route";
const ir = () => POST(new Request("http://x/api/mensagens/saiu", { method: "POST" }));
beforeEach(() => Object.assign(st, { origemOk: true, off: null, user: { id: "a".repeat(24) }, gravou: [] }));

it("grava a saída só de quem pediu", async () => {
  expect((await ir()).status).toBe(204);
  expect(st.gravou).toEqual([{ where: { id: "a".repeat(24) }, data: { saiuEm: expect.any(Date) } }]);
});
it("outro site, sem login ou Mensagens desligadas: não grava", async () => {
  st.origemOk = false; expect((await ir()).status).toBe(403);
  st.origemOk = true; st.user = null; expect((await ir()).status).toBe(401);
  st.off = new Response(null, { status: 404 }); expect((await ir()).status).toBe(404);
  expect(st.gravou).toEqual([]);
});
