import { beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_CARDS_ESTUDO } from "./board";

const db = vi.hoisted(() => ({ cartolina: { findUnique: vi.fn(), updateMany: vi.fn() }, cartolinaMembro: { findUnique: vi.fn() } }));
vi.mock("@/src/lib/prisma", () => ({ prisma: db }));
vi.mock("@/lib/collab/realtime", () => ({ triggerSafe: vi.fn() }));
import { patchBoardEstudos } from "./board-server";
const id = "aaaaaaaaaaaaaaaaaaaaaaaa", dono = "bbbbbbbbbbbbbbbbbbbbbbbb", leitor = "cccccccccccccccccccccccc";
const row = () => ({ id, ownerId: dono, surface: "meus-estudos", titulo: "Estudos", rev: 0, updatedAt: new Date(), cards: [{ id: "nota", tipo: "nota", x: 0, y: 0, w: 260 }] });
beforeEach(() => { vi.resetAllMocks(); db.cartolina.findUnique.mockResolvedValue(row()); });

describe("permissões e capacidade do board", () => {
  it("não permite que um leitor grave", async () => {
    db.cartolinaMembro.findUnique.mockResolvedValue({ papel: "leitor" });
    expect(await patchBoardEstudos(id, leitor, { upsert: [{ id: "nota", tipo: "nota", x: 42, y: 0 }] })).toEqual({ ok: false, motivo: "forbidden" });
    expect(db.cartolina.updateMany).not.toHaveBeenCalled();
  });
  it("recusa adicionar acima da capacidade sem gravar só parte da operação", async () => {
    db.cartolina.findUnique.mockResolvedValue({ ...row(), cards: Array.from({ length: MAX_CARDS_ESTUDO }, (_, i) => ({ id: `n${i}`, tipo: "nota", x: 0, y: 0, w: 260 })) });
    expect(await patchBoardEstudos(id, dono, { upsert: [{ id: "nova", tipo: "nota", x: 10, y: 10 }] })).toEqual({ ok: false, motivo: "limite" });
    expect(db.cartolina.updateMany).not.toHaveBeenCalled();
  });
});
