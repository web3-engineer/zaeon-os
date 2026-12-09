import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
const m = vi.hoisted(() => ({ userId: "u1" as string | null, lerDadosDoMapa: null as any, usuario: null as any }));
vi.mock("@/src/lib/ratelimit", () => ({ guard: async () => ({ ok: true }) }));
vi.mock("@/lib/agent/transcript", () => ({ resolveUserId: async () => m.userId }));
vi.mock("@/lib/estudo/server", () => ({
  prismaDb: async () => ({ user: { findUnique: async (a: any) => (a?.where?.id === m.userId ? m.usuario : null) } }),
  lerDadosDoMapa: (...a: any[]) => m.lerDadosDoMapa(...a),
}));
beforeEach(() => { m.userId = "u1"; m.usuario = null; process.env.ESTUDO_ARTEFATO = "1"; });
afterEach(() => { delete process.env.ESTUDO_ARTEFATO; });
const req = () => new Request("http://x/api/estudo/e1/mapa");
const ctx = { params: { id: "e1" } };

import { GET } from "./route";

describe("GET /api/estudo/[id]/mapa", () => {
  it("flag off: 404; sem sessão: 401", async () => {
    delete process.env.ESTUDO_ARTEFATO;
    expect((await GET(req(), ctx)).status).toBe(404);
    process.env.ESTUDO_ARTEFATO = "1"; m.userId = null;
    expect((await GET(req(), ctx)).status).toBe(401);
  });
  it("estranho: 404", async () => {
    m.lerDadosDoMapa = vi.fn(async () => null);
    expect((await GET(req(), ctx)).status).toBe(404);
  });
  it("membro: título, árvore, autores sem conteúdo, eu e feitas", async () => {
    const arvore = [{ id: "m1", tipo: "modulo", titulo: "M", filhos: [{ id: "l1", tipo: "licao", titulo: "L", filhos: [] }] }];
    m.lerDadosDoMapa = vi.fn(async () => ({ estudo: { id: "e1", titulo: "T", arvore, ownerId: "u9" }, arquivos: [{ noId: "l1", autorId: "u2", autorNome: "Ana", criadoEm: 5 }], papel: "leitor" }));
    m.usuario = { progressoEstudos: { e1: { feitas: ["l1"], em: 1 } } };
    const d = await (await GET(req(), ctx)).json();
    expect(m.lerDadosDoMapa).toHaveBeenCalledWith(expect.anything(), "e1", "u1");
    expect(d).toEqual({ estudo: { titulo: "T", arvore }, arquivos: [{ noId: "l1", autorId: "u2", autorNome: "Ana", criadoEm: 5 }], eu: "u1", feitas: ["l1"] });
  });
  it("estudo gerado: devolve coletivo, dominio, geracao e mapa; estudo antigo não tem as chaves", async () => {
    const geracao = { estado: "gerando", total: 1, feitas: 0, falhas: 0, ordem: ["l1"], objetivos: {} };
    const mapa = { partes: [], tarefas: [] };
    m.lerDadosDoMapa = vi.fn(async () => ({ estudo: { id: "e1", titulo: "T", arvore: [], coletivo: true, dominio: "codigo", geracao, mapa }, arquivos: [], papel: "dono" }));
    const d = await (await GET(req(), ctx)).json();
    expect(d.estudo).toEqual({ titulo: "T", arvore: [], coletivo: true, dominio: "codigo", geracao, mapa });
    m.lerDadosDoMapa = vi.fn(async () => ({ estudo: { id: "e1", titulo: "T", arvore: [], coletivo: null, dominio: null, geracao: null, mapa: null }, arquivos: [], papel: "dono" }));
    expect(Object.keys((await (await GET(req(), ctx)).json()).estudo)).toEqual(["titulo", "arvore"]);
  });
});
