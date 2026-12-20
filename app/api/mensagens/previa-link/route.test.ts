/**
 * #988 (ideia 8) — /api/mensagens/previa-link: só logado, só endereço público, a imagem com cabeçalhos seguros.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ u: null as null | { id: string }, previa: vi.fn(), imagem: vi.fn() }));
vi.mock("@/lib/canal/server", () => ({ sessaoUsuario: async () => m.u }));
vi.mock("@/lib/mensagens/previaLink.server", () => ({ previaDoLink: (u: string) => m.previa(u), imagemDoLink: (u: string) => m.imagem(u) }));

import { GET } from "./route";

const req = (q: string) => new Request(`http://x/api/mensagens/previa-link?${q}`);
beforeEach(() => {
  process.env.MENSAGENS = "1";
  m.u = { id: "a".repeat(24) };
  m.previa = vi.fn(async (url: string) => ({ url, site: "Exemplo", titulo: "Título", descricao: null, imagem: null }));
  m.imagem = vi.fn(async () => ({ tipo: "image/png", bytes: Buffer.from([1, 2, 3]) }));
});

describe("#988 · /api/mensagens/previa-link", () => {
  it("sem login: 401 (e não busca nada)", async () => {
    m.u = null;
    expect((await GET(req("url=https://exemplo.com.br"))).status).toBe(401);
    expect(m.previa).not.toHaveBeenCalled();
  });
  it("com a flag desligada: 404", async () => {
    process.env.MENSAGENS = "0";
    expect((await GET(req("url=https://exemplo.com.br"))).status).toBe(404);
  });
  it("endereço público: devolve a prévia", async () => {
    const r = await GET(req(`url=${encodeURIComponent("https://exemplo.com.br/artigo")}`));
    expect(r.status).toBe(200);
    expect((await r.json()).previa.titulo).toBe("Título");
  });
  it("endereço interno, sem http ou longo demais: 400 (e não busca)", async () => {
    for (const u of ["http://127.0.0.1/admin", "http://localhost:3000", "file:///etc/passwd", "javascript:alert(1)", `https://a.com/${"x".repeat(2100)}`, ""]) {
      expect((await GET(req(`url=${encodeURIComponent(u)}`))).status).toBe(400);
    }
    expect(m.previa).not.toHaveBeenCalled();
  });
  it("imagem: bytes com o tipo certo, nosniff e CSP fechada; sem imagem, 404", async () => {
    const r = await GET(req(`img=${encodeURIComponent("https://exemplo.com.br/capa.png")}`));
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("image/png");
    expect(r.headers.get("x-content-type-options")).toBe("nosniff");
    expect(r.headers.get("content-security-policy")).toBe("default-src 'none'");
    expect(new Uint8Array(await r.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
    m.imagem = vi.fn(async () => null);
    expect((await GET(req(`img=${encodeURIComponent("https://exemplo.com.br/x.svg")}`))).status).toBe(404);
    expect((await GET(req(`img=${encodeURIComponent("http://10.0.0.1/a.png")}`))).status).toBe(400);
  });
});
