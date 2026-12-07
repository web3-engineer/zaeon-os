/** #934: GET /api/estudos/board?lista=1 — os boards da sidebar ("Em grupo"): leve, e sem criar o meu board */
import { beforeEach, describe, expect, it, vi } from "vitest";

const EU = "a".repeat(24), MARTINEZ = "f".repeat(24);
const db = vi.hoisted(() => ({
  cartolina: { findFirst: vi.fn(), findMany: vi.fn(), create: vi.fn() },
  cartolinaMembro: { findMany: vi.fn() },
  user: { findMany: vi.fn() },
}));
vi.mock("@/src/lib/prisma", () => ({ prisma: db }));
vi.mock("@/lib/collab/realtime", () => ({ triggerSafe: vi.fn() }));
vi.mock("@/lib/estudos/rota", () => ({ entrarNoBoard: async () => ({ userId: EU }) }));
vi.mock("@/lib/estudos/forum", () => ({ forumOn: () => true }));
import { GET } from "./route";

beforeEach(() => {
  vi.resetAllMocks();
  db.cartolinaMembro.findMany.mockResolvedValue([{ cartolinaId: "b2" }]);
  db.cartolina.findMany.mockResolvedValue([{ id: "b2", titulo: "MBA em Data Science", ownerId: MARTINEZ }]);
  db.user.findMany.mockResolvedValue([{ id: MARTINEZ, name: "Martinez" }]);
});

const pedir = (url: string) => GET(new Request(`http://x${url}`));

describe("#934 · GET /api/estudos/board?lista=1", () => {
  it("devolve o meu board e os de convite (só id e título)", async () => {
    db.cartolina.findFirst.mockResolvedValue({ id: "b1", titulo: "Meus estudos" });
    const r = await pedir("/api/estudos/board?lista=1");
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ meu: { id: "b1", titulo: "Meus estudos" }, compartilhados: [{ id: "b2", titulo: "MBA em Data Science", donoNome: "Martinez" }] });
    // leve: só id e título do meu, sem os cards — e só o MEU board de ESTUDOS
    const q = db.cartolina.findFirst.mock.calls[0][0];
    expect(q.select).toEqual({ id: true, titulo: true });
    expect(q.where).toEqual({ ownerId: EU, surface: "meus-estudos" });
    // os de convite: só onde EU sou membro, só os de estudos, no máximo 50
    expect(db.cartolinaMembro.findMany.mock.calls[0][0].where).toEqual({ userId: EU });
    const c = db.cartolina.findMany.mock.calls[0][0];
    expect(c.where).toEqual({ id: { in: ["b2"] }, surface: "meus-estudos" });
    expect(c.take).toBe(50);
  });

  it("quem ainda não tem board: meu = null, e NÃO cria um", async () => {
    db.cartolina.findFirst.mockResolvedValue(null);
    const r = await pedir("/api/estudos/board?lista=1");
    expect((await r.json()).meu).toBeNull();
    expect(db.cartolina.create).not.toHaveBeenCalled();
  });

  it("sem o ?lista=1, continua como antes (abre o meu board e cria na primeira vez)", async () => {
    db.cartolina.findFirst.mockResolvedValue(null);
    db.cartolina.create.mockResolvedValue({ id: "novo", ownerId: EU, surface: "meus-estudos", titulo: "Meus estudos", rev: 0, updatedAt: new Date(), cards: [] });
    const r = await pedir("/api/estudos/board");
    const j = await r.json();
    expect(db.cartolina.create).toHaveBeenCalledTimes(1);
    expect(j.board.id).toBe("novo");
    expect(j.forum).toBe(true);
  });
});
