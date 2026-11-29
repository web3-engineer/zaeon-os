import { describe, it, expect, vi } from "vitest";
import { estudoDoChat } from "./chat-server";
import type { NoEstudo } from "./tipos";

const arvore: NoEstudo[] = [{ id: "m1", tipo: "modulo", titulo: "Corpo", filhos: [
  { id: "l1", tipo: "licao", titulo: "Ossos", filhos: [] },
  { id: "l2", tipo: "licao", titulo: "Sistema Nervoso", filhos: [] },
  { id: "l3", tipo: "licao", titulo: "Sistema Digestório", filhos: [] },
] }];

function fake(conv: any | null, papel: "dono" | "leitor" = "dono") {
  const upd = vi.fn(async () => ({}));
  const db: any = {
    estudo: {
      create: vi.fn(async ({ data }: any) => ({ id: "e1", ...data, rev: 0 })),
      findUnique: vi.fn(async () => ({ id: "e0", ownerId: papel === "dono" ? "u1" : "outro", titulo: "T", arvore, rev: 0, status: "ativo" })),
    },
    estudoMembro: { findUnique: vi.fn(async () => (papel === "leitor" ? { papel: "leitor" } : null)) },
    conversation: { findFirst: vi.fn(async () => conv), update: upd },
  };
  const ensure = vi.fn(async () => { conv = { id: "c1", estudoId: null, noId: null }; return "c1"; });
  return { db, upd, ensure, gen: (async () => { throw new Error("x"); }) as any };
}

describe("estudoDoChat", () => {
  it("criar: cria, liga à 1ª lição (criando a conversa se faltar)", async () => {
    const f = fake(null);
    const r = await estudoDoChat({ userId: "u1", scopeId: "s1", prompt: "cria um estudo de anatomia" }, { db: f.db, ensure: f.ensure, gen: f.gen });
    expect(f.ensure).toHaveBeenCalledWith("u1", "estudos", "s1", {});
    expect(r).toMatchObject({ estudoId: "e1", acao: "criado" });
    const d = (f.upd.mock.calls[0] as any)[0];
    expect(d.where).toEqual({ id: "c1" });
    expect(d.data.estudoId).toBe("e1");
    expect(d.data.noId).toBeTruthy();
  });
  it("mover: ignora caixa e acento", async () => {
    const f = fake({ id: "c1", estudoId: "e0", noId: "l1" });
    const r = await estudoDoChat({ userId: "u1", scopeId: "s1", prompt: "põe isso em sistema NERVOSO" }, { db: f.db, ensure: f.ensure, gen: f.gen });
    expect(r).toMatchObject({ estudoId: "e0", acao: "movido", licao: "Sistema Nervoso" });
    expect((f.upd.mock.calls[0] as any)[0].data).toEqual({ noId: "l2" });
  });
  it("mover: startsWith único; ambíguo/ausente = licao_nao_encontrada", async () => {
    const f = fake({ id: "c1", estudoId: "e0", noId: "l1" });
    const ok = await estudoDoChat({ userId: "u1", scopeId: "s1", prompt: "salva na lição osso" }, { db: f.db, ensure: f.ensure, gen: f.gen });
    expect(ok).toMatchObject({ licao: "Ossos" });
    const amb = await estudoDoChat({ userId: "u1", scopeId: "s1", prompt: "salva na lição Sistema" }, { db: f.db, ensure: f.ensure, gen: f.gen });
    expect(amb).toMatchObject({ acao: "movido", motivo: "licao_nao_encontrada" });
    const nao = await estudoDoChat({ userId: "u1", scopeId: "s1", prompt: "salva na lição Zzz" }, { db: f.db, ensure: f.ensure, gen: f.gen });
    expect(nao).toMatchObject({ motivo: "licao_nao_encontrada" });
  });
  it("mover sem estudo ou leitor = sem_estudo", async () => {
    const a = fake({ id: "c1", estudoId: null, noId: null });
    expect(await estudoDoChat({ userId: "u1", scopeId: "s1", prompt: "põe isso em Ossos" }, { db: a.db, ensure: a.ensure, gen: a.gen })).toMatchObject({ motivo: "sem_estudo" });
    const b = fake({ id: "c1", estudoId: "e0", noId: "l1" }, "leitor");
    expect(await estudoDoChat({ userId: "u1", scopeId: "s1", prompt: "põe isso em Ossos" }, { db: b.db, ensure: b.ensure, gen: b.gen })).toMatchObject({ motivo: "sem_estudo" });
  });
  it("sem intenção → null", async () => {
    const f = fake(null);
    expect(await estudoDoChat({ userId: "u1", scopeId: "s1", prompt: "oi" }, { db: f.db, ensure: f.ensure, gen: f.gen })).toBeNull();
  });
});
