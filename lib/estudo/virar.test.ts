import { describe, it, expect, vi } from "vitest";
import { virarEstudo } from "./virar";

function fake(conv: any, metas: unknown[] = []) {
  const arqs: any[] = []; let criado: any = null;
  const db: any = {
    estudo: { create: vi.fn(async ({ data }: any) => (criado = { id: "e1", rev: 0, status: "ativo", ...data })), findUnique: vi.fn(async () => criado) },
    estudoMembro: { findUnique: vi.fn(async () => null) },
    estudoArquivo: {
      findFirst: vi.fn(async () => null), findMany: vi.fn(async () => []),
      create: vi.fn(async ({ data }: any) => { arqs.push(data); return { id: "a" + arqs.length, ...data }; }),
    },
    conversation: { findFirst: vi.fn(async () => conv), update: vi.fn(async ({ data }: any) => { Object.assign(conv, data); }) },
    chatMessage: { findMany: vi.fn(async () => metas.map((meta) => ({ meta }))) },
  };
  return { db, arqs };
}
const gen = (async () => { throw new Error("x"); }) as any;

describe("virarEstudo", () => {
  it("404 sem conversa; 409 se já ligada", async () => {
    expect(await virarEstudo(fake(null).db, { userId: "u1", scopeId: "s", gen })).toEqual({ ok: false, motivo: "nao_existe" });
    expect(await virarEstudo(fake({ id: "c", estudoId: "e9", noId: "n" }).db, { userId: "u1", scopeId: "s", gen })).toEqual({ ok: false, motivo: "conflito", estudoId: "e9" });
  });
  it("cria pelo título, liga e importa os blocos já gravados", async () => {
    const conv: any = { id: "c1", title: "Anatomia", tituloSugerido: null, estudoId: null, noId: null };
    const f = fake(conv, [{ bloco: { studioKind: "diagram", artifactId: "d1", title: "Mapa" } }, {}, null, { bloco: { studioKind: "aula", artifactId: "a1" } }]);
    const r = await virarEstudo(f.db, { userId: "u1", scopeId: "s", gen });
    expect(r).toEqual({ ok: true, id: "e1", rev: 0 });
    expect(f.db.estudo.create.mock.calls[0][0].data.titulo).toBe("Anatomia");
    expect(conv.estudoId).toBe("e1");
    expect(conv.noId).toBeTruthy();
    expect(f.arqs.map((x) => x.chave)).toEqual(["studio:d1", "studio:a1"]);
  });
  it("sem título cai em 'Meu estudo'", async () => {
    const f = fake({ id: "c1", title: null, tituloSugerido: null, estudoId: null, noId: null });
    await virarEstudo(f.db, { userId: "u1", scopeId: "s", gen });
    expect(f.db.estudo.create.mock.calls[0][0].data.titulo).toBe("Meu estudo");
  });
});
