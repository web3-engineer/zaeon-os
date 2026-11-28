/** /api/estudos/pedidos (abertos, ordem por apoio) e /[slug]/apoiar (P2). Prisma/sessão mockados. */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const A = "a".repeat(24), B = "b".repeat(24);
const state: { user: any; linhas: any[] } = { user: null, linhas: [] };

vi.mock("@/lib/canal/server", () => ({
  sessaoUsuario: async () => state.user,
  pessoas: async (ids: string[]) => new Map(ids.map((id) => [id, { id, nome: id === A ? "Ana" : "Bia", avatar: null }])),
  prisma: {
    pedidoEstudo: {
      findMany: async ({ where }: any) => state.linhas.filter((l) => l.status === where.status),
      findUnique: async ({ where }: any) => state.linhas.find((l) => l.slug === where.slug) ?? null,
      updateMany: async ({ where, data }: any) => {
        const l = state.linhas.find((x) => x.id === where.id && x.status === where.status && !x.apoiadores.includes(where.NOT.apoiadores.has));
        if (!l) return { count: 0 };
        l.apoiadores = [...l.apoiadores, data.apoiadores.push];
        return { count: 1 };
      },
    },
  },
}));
vi.mock("@/src/lib/ratelimit", () => ({ guard: async () => ({ ok: true }) }));

import { GET } from "./route";
import { POST } from "./[slug]/apoiar/route";

const user = (id: string) => ({ id, name: "N", image: null, email: "e@x", role: null });
const linha = (slug: string, apoiadores: string[], extra: any = {}) => ({ id: slug, slug, chave: slug, autorId: A, titulo: slug, descricao: "", nicho: "", tags: [], cursoId: null, status: "aberto", apoiadores, criadoEm: new Date("2026-11-28T10:00:00Z"), ...extra });
const apoiar = (slug: string) => POST(new Request("http://x", { method: "POST" }), { params: { slug } });

beforeEach(() => {
  vi.stubEnv("PEDIDOS_ESTUDO", "1"); vi.stubEnv("MENSAGENS", "1");
  state.user = null;
  state.linhas = [linha("um-apoio", []), linha("tres-apoios", [B, "c".repeat(24)]), linha("fechado", [], { status: "publicado" })];
});
afterEach(() => vi.unstubAllEnvs());

describe("GET /api/estudos/pedidos", () => {
  it("flag desligada → 404", async () => {
    vi.stubEnv("PEDIDOS_ESTUDO", "0");
    expect((await GET()).status).toBe(404);
  });
  it("anônimo lê: só abertos, mais apoiados primeiro, ninguém 'apoiando', sem pedir pelo chat", async () => {
    const j = await (await GET()).json();
    expect(j.pedidos.map((p: any) => [p.slug, p.apoios])).toEqual([["tres-apoios", 3], ["um-apoio", 1]]);
    expect(j.pedidos.every((p: any) => p.apoiando === false)).toBe(true);
    expect(j.pedidos[0].autor).toBe("Ana");
    expect(j.podePedirNoChat).toBe(false);
  });
  it("logado: marca o que eu apoio; pedir pelo chat só com MENSAGENS ligada", async () => {
    state.user = user(B);
    let j = await (await GET()).json();
    expect(j.pedidos.find((p: any) => p.slug === "tres-apoios").apoiando).toBe(true);
    expect(j.podePedirNoChat).toBe(true);
    vi.stubEnv("MENSAGENS", "0");
    j = await (await GET()).json();
    expect(j.podePedirNoChat).toBe(false);
  });
});

describe("POST /api/estudos/pedidos/[slug]/apoiar", () => {
  it("flag desligada → 404; anônimo → 401", async () => {
    vi.stubEnv("PEDIDOS_ESTUDO", "0");
    expect((await apoiar("um-apoio")).status).toBe(404);
    vi.stubEnv("PEDIDOS_ESTUDO", "1");
    expect((await apoiar("um-apoio")).status).toBe(401);
  });
  it("apoiar duas vezes conta uma", async () => {
    state.user = user(B);
    expect(await (await apoiar("um-apoio")).json()).toEqual({ apoios: 2, apoiando: true });
    expect(await (await apoiar("um-apoio")).json()).toEqual({ apoios: 2, apoiando: true });
  });
  it("fechado → 409; inexistente ou slug inválido → 404", async () => {
    state.user = user(B);
    expect((await apoiar("fechado")).status).toBe(409);
    expect((await apoiar("nada")).status).toBe(404);
    expect((await apoiar("../x")).status).toBe(404);
  });
});
