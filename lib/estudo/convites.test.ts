import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  estudo: { findUnique: vi.fn(), findMany: vi.fn() },
  estudoMembro: { findUnique: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn() },
  conviteEstudo: { upsert: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn(), findMany: vi.fn() },
  user: { findUnique: vi.fn(), findMany: vi.fn() },
  $transaction: vi.fn(),
}));
vi.mock("@/src/lib/prisma", () => ({ prisma: db }));
import { conviteDoUsuario, criarConviteEstudo, removerMembro, responderConviteEstudo } from "./convites";

const conviteId = "dddddddddddddddddddddddd";
const estudoId = "aaaaaaaaaaaaaaaaaaaaaaaa", dono = "bbbbbbbbbbbbbbbbbbbbbbbb", alvo = "cccccccccccccccccccccccc";
const pendente = { id: conviteId, estudoId, paraId: alvo, deId: dono, papel: "editor", status: "pendente" };
beforeEach(() => {
  vi.resetAllMocks();
  db.estudo.findUnique.mockResolvedValue({ id: estudoId, ownerId: dono });
  db.user.findUnique.mockResolvedValue({ id: alvo });
  db.estudoMembro.findUnique.mockResolvedValue(null);
  db.$transaction.mockImplementation(async (fn) => fn(db));
});

describe("convites do estudo", () => {
  it("só o dono convida", async () => {
    expect(await criarConviteEstudo(estudoId, alvo, dono, "editor")).toEqual({ ok: false, reason: "forbidden" });
    expect(db.conviteEstudo.upsert).not.toHaveBeenCalled();
  });
  it("rejeita papel inválido, ids ruins e auto-convite", async () => {
    expect(await criarConviteEstudo(estudoId, dono, alvo, "dono")).toEqual({ ok: false, reason: "invalid" });
    expect(await criarConviteEstudo("x", dono, alvo, "editor")).toEqual({ ok: false, reason: "invalid" });
    expect(await criarConviteEstudo(estudoId, dono, dono, "editor")).toEqual({ ok: false, reason: "invalid" });
  });
  it("estudo ou conta inexistente = not_found; já membro = conflict", async () => {
    db.estudo.findUnique.mockResolvedValue(null);
    expect(await criarConviteEstudo(estudoId, dono, alvo, "editor")).toEqual({ ok: false, reason: "not_found" });
    db.estudo.findUnique.mockResolvedValue({ id: estudoId, ownerId: dono });
    db.user.findUnique.mockResolvedValue(null);
    expect(await criarConviteEstudo(estudoId, dono, alvo, "editor")).toEqual({ ok: false, reason: "not_found" });
    db.user.findUnique.mockResolvedValue({ id: alvo });
    db.estudoMembro.findUnique.mockResolvedValue({ id: "m" });
    expect(await criarConviteEstudo(estudoId, dono, alvo, "editor")).toEqual({ ok: false, reason: "conflict" });
  });
  it("convite não dá acesso antes de aceito", async () => {
    db.conviteEstudo.upsert.mockResolvedValue({ id: "i" });
    expect(await criarConviteEstudo(estudoId, dono, alvo, "leitor")).toEqual({ ok: true });
    expect(db.conviteEstudo.upsert).toHaveBeenCalledWith(expect.objectContaining({ where: { estudoId_paraId: { estudoId, paraId: alvo } } }));
    expect(db.estudoMembro.upsert).not.toHaveBeenCalled();
  });
  it("outro usuário não aceita convite alheio", async () => {
    db.conviteEstudo.findUnique.mockResolvedValue(pendente);
    expect(await responderConviteEstudo(conviteId, dono, true)).toEqual({ ok: false, reason: "not_found" });
    expect(db.estudoMembro.upsert).not.toHaveBeenCalled();
  });
  it("recusar marca recusado sem criar membro", async () => {
    db.conviteEstudo.findUnique.mockResolvedValue(pendente);
    db.conviteEstudo.updateMany.mockResolvedValue({ count: 1 });
    expect(await responderConviteEstudo(conviteId, alvo, false)).toEqual({ ok: true });
    expect(db.conviteEstudo.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: { status: "recusado" } }));
    expect(db.estudoMembro.upsert).not.toHaveBeenCalled();
  });
  it("resposta concorrente vencedora = conflict, sem membro", async () => {
    db.conviteEstudo.findUnique.mockResolvedValue(pendente);
    db.conviteEstudo.updateMany.mockResolvedValue({ count: 0 });
    expect(await responderConviteEstudo(conviteId, alvo, true)).toEqual({ ok: false, reason: "conflict" });
    expect(db.estudoMembro.upsert).not.toHaveBeenCalled();
  });
  it("aceitar cria o membro na transação sem rebaixar existente", async () => {
    db.conviteEstudo.findUnique.mockResolvedValue(pendente);
    db.conviteEstudo.updateMany.mockResolvedValue({ count: 1 });
    expect(await responderConviteEstudo(conviteId, alvo, true)).toEqual({ ok: true });
    expect(db.$transaction).toHaveBeenCalled();
    expect(db.estudoMembro.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { estudoId_userId: { estudoId, userId: alvo } },
      create: { estudoId, userId: alvo, papel: "editor" }, update: {},
    }));
  });
  it("removerMembro: só o dono, nunca o dono", async () => {
    expect(await removerMembro(estudoId, alvo, alvo)).toEqual({ ok: false, reason: "forbidden" });
    expect(await removerMembro(estudoId, dono, dono)).toEqual({ ok: false, reason: "invalid" });
    expect(db.estudoMembro.deleteMany).not.toHaveBeenCalled();
    db.estudoMembro.deleteMany.mockResolvedValue({ count: 1 });
    expect(await removerMembro(estudoId, dono, alvo)).toEqual({ ok: true });
    expect(db.estudoMembro.deleteMany).toHaveBeenCalledWith({ where: { estudoId, userId: alvo } });
    db.estudo.findUnique.mockResolvedValue(null);
    expect(await removerMembro(estudoId, dono, alvo)).toEqual({ ok: false, reason: "not_found" });
  });
  it("conviteDoUsuario traz título e nome em lote", async () => {
    db.conviteEstudo.findMany.mockResolvedValue([pendente, { ...pendente, id: "e".repeat(24), estudoId: "f".repeat(24) }]);
    db.estudo.findMany.mockResolvedValue([{ id: estudoId, titulo: "Cálculo" }]);
    db.user.findMany.mockResolvedValue([{ id: dono, name: "Ana" }]);
    const r = await conviteDoUsuario(alvo);
    expect(db.estudo.findMany).toHaveBeenCalledTimes(1);
    expect(db.user.findMany).toHaveBeenCalledTimes(1);
    expect(r[0]).toEqual({ id: conviteId, estudoId, papel: "editor", titulo: "Cálculo", deNome: "Ana", em: null });
    expect(r[1].titulo).toBe("");
  });

  it("#917: conviteDoUsuario traz a hora do reenvio (updatedAt), o mais novo primeiro", async () => {
    const criado = new Date("2026-12-04T11:18:00Z"), reenviado = new Date("2026-12-05T03:50:00Z");
    db.conviteEstudo.findMany.mockResolvedValue([{ ...pendente, createdAt: criado, updatedAt: reenviado }]);
    db.estudo.findMany.mockResolvedValue([{ id: estudoId, titulo: "Bio" }]);
    db.user.findMany.mockResolvedValue([]);
    const r = await conviteDoUsuario(alvo);
    expect(r[0].em).toBe(reenviado.toISOString());
    expect(db.conviteEstudo.findMany).toHaveBeenCalledWith(expect.objectContaining({ orderBy: { updatedAt: "desc" } }));
  });
});
