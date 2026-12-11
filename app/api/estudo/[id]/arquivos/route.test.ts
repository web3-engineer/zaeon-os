import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
const m = vi.hoisted(() => ({ userId: "u1" as string | null, s: {} as Record<string, any>, c: {} as Record<string, any> }));
vi.mock("@/src/lib/ratelimit", () => ({ guard: async () => ({ ok: true }) }));
vi.mock("@/lib/agent/transcript", () => ({ resolveUserId: async () => m.userId }));
vi.mock("@/src/lib/prisma", () => ({ prisma: { user: { findMany: async () => [{ id: "p1", name: "Ana" }] } } }));
vi.mock("@/lib/estudo/server", async (orig) => ({ ...(await orig<object>()), prismaDb: async () => ({}), ...Object.fromEntries(["papelNoEstudo","criarEstudo","listarEstudos","lerEstudo","salvarArvore","criarArquivo","moverArquivo","renomearArquivo","apagarArquivo","apagarEstudo","editarConteudo"].map((k) => [k, (...a: any[]) => m.s[k](...a)])) }));
vi.mock("@/lib/estudo/convites", () => Object.fromEntries(["criarConviteEstudo","responderConviteEstudo","removerMembro","conviteDoUsuario"].map((k) => [k, (...a: any[]) => m.c[k](...a)])));
beforeEach(() => { m.userId = "u1"; m.s = {}; m.c = {}; process.env.ESTUDO_ARTEFATO = "1"; });
afterEach(() => { delete process.env.ESTUDO_ARTEFATO; });
const req = (method: string, body?: unknown, qs = "") => new Request("http://x/api/estudo" + qs, { method, body: body === undefined ? undefined : JSON.stringify(body) });
const ctx = { params: { id: "e1" } };

import { DELETE, PATCH, POST } from "./route";

describe("/api/estudo/[id]/arquivos", () => {
  it("flag off 404; sem sessão 401", async () => {
    delete process.env.ESTUDO_ARTEFATO;
    expect((await POST(req("POST", {}), ctx)).status).toBe(404);
    process.env.ESTUDO_ARTEFATO = "1"; m.userId = null;
    expect((await PATCH(req("PATCH", {}), ctx)).status).toBe(401);
    expect((await DELETE(req("DELETE"), ctx)).status).toBe(401);
  });
  it("POST: leitor = 403 sem criar; estranho = 404", async () => {
    m.s.criarArquivo = vi.fn();
    m.s.papelNoEstudo = vi.fn(async () => ({ papel: "leitor" }));
    expect((await POST(req("POST", { noId: "l1", nome: "a.md" }), ctx)).status).toBe(403);
    m.s.papelNoEstudo = vi.fn(async () => null);
    expect((await POST(req("POST", { noId: "l1", nome: "a.md" }), ctx)).status).toBe(404);
    expect(m.s.criarArquivo).not.toHaveBeenCalled();
  });
  it("POST: editor cria origem voce, autor da sessão, chave voce:<id>", async () => {
    m.s.papelNoEstudo = vi.fn(async () => ({ papel: "editor" }));
    m.s.criarArquivo = vi.fn(async () => ({ ok: true, id: "a1", novo: true }));
    const r = await POST(req("POST", { noId: "l1", nome: " a.md ", conteudo: "oi", autorId: "x", origem: "chat" }), ctx);
    expect(await r.json()).toEqual({ ok: true, id: "a1" });
    const arg = m.s.criarArquivo.mock.calls[0][1];
    expect(arg).toMatchObject({ estudoId: "e1", noId: "l1", nome: "a.md", conteudo: "oi", origem: "voce", autorId: "u1" });
    expect(arg.chave).toMatch(/^voce:.+/);
  });
  it("POST: limites e no_invalido", async () => {
    m.s.papelNoEstudo = vi.fn(async () => ({ papel: "dono" }));
    m.s.criarArquivo = vi.fn(async () => ({ ok: false, motivo: "no_invalido" }));
    expect((await POST(req("POST", { noId: "l1", nome: "x".repeat(121) }), ctx)).status).toBe(400);
    expect((await POST(req("POST", { noId: "l1", nome: "a", conteudo: "x".repeat(200_001) }), ctx)).status).toBe(400);
    expect((await POST(req("POST", { noId: "l1", nome: "a", conteudo: "x".repeat(200_000) }), ctx)).status).toBe(400); // no_invalido do repositório
    expect(m.s.criarArquivo).toHaveBeenCalledTimes(1);
  });
  it("PATCH: leitor 403, estranho 404; mover e renomear", async () => {
    m.s.moverArquivo = vi.fn(async () => ({ ok: false, motivo: "sem_permissao" }));
    expect((await PATCH(req("PATCH", { arquivoId: "a1", noId: "l2" }), ctx)).status).toBe(403);
    m.s.moverArquivo = vi.fn(async () => ({ ok: false, motivo: "nao_existe" }));
    expect((await PATCH(req("PATCH", { arquivoId: "a1", noId: "l2" }), ctx)).status).toBe(404);
    m.s.moverArquivo = vi.fn(async () => ({ ok: true }));
    m.s.renomearArquivo = vi.fn(async () => ({ ok: true, nome: "b-2.md" }));
    const r = await PATCH(req("PATCH", { arquivoId: "a1", noId: "l2", nome: "b.md" }), ctx);
    expect(await r.json()).toEqual({ ok: true, nome: "b-2.md" });
    expect((await PATCH(req("PATCH", { arquivoId: "a1" }), ctx)).status).toBe(400);
  });
  it("DELETE ?arquivoId=: leitor 403 e dono ok", async () => {
    m.s.apagarArquivo = vi.fn(async () => ({ ok: false, motivo: "sem_permissao" }));
    expect((await DELETE(req("DELETE", undefined, "?arquivoId=a1"), ctx)).status).toBe(403);
    m.s.apagarArquivo = vi.fn(async () => ({ ok: true }));
    expect((await DELETE(req("DELETE", undefined, "?arquivoId=a1"), ctx)).status).toBe(200);
    expect(m.s.apagarArquivo.mock.calls[0].slice(1)).toEqual(["e1", "u1", "a1"]);
    expect((await DELETE(req("DELETE"), ctx)).status).toBe(400);
  });
  it("POST do '+': diagrama e código (com a linguagem); tipo ou linguagem fora da lista = 400", async () => {
    m.s.papelNoEstudo = vi.fn(async () => ({ papel: "editor" }));
    m.s.criarArquivo = vi.fn(async () => ({ ok: true, id: "a9", novo: true }));
    expect((await POST(req("POST", { noId: "l1", nome: "D.diagrama", tipo: "diagrama", conteudo: "x" }), ctx)).status).toBe(200);
    expect(m.s.criarArquivo.mock.calls[0][1]).toMatchObject({ tipo: "diagrama" });
    expect((await POST(req("POST", { noId: "l1", nome: "a.py", tipo: "codigo", lang: "python" }), ctx)).status).toBe(200);
    expect(m.s.criarArquivo.mock.calls[1][1]).toMatchObject({ tipo: "codigo", lang: "python" });
    expect((await POST(req("POST", { noId: "l1", nome: "a", tipo: "aula" }), ctx)).status).toBe(400);
    expect((await POST(req("POST", { noId: "l1", nome: "a", tipo: "codigo", lang: "cobol" }), ctx)).status).toBe(400);
  });
  it("PATCH conteudo: salva pelo repositório; sem permissão = 403; grande demais = 400", async () => {
    m.s.editarConteudo = vi.fn(async () => ({ ok: true }));
    expect((await PATCH(req("PATCH", { arquivoId: "a1", conteudo: "notas" }), ctx)).status).toBe(200);
    expect(m.s.editarConteudo).toHaveBeenCalledWith(expect.anything(), "e1", "u1", "a1", "notas");
    m.s.editarConteudo = vi.fn(async () => ({ ok: false, motivo: "sem_permissao" }));
    expect((await PATCH(req("PATCH", { arquivoId: "a1", conteudo: "x" }), ctx)).status).toBe(403);
    expect((await PATCH(req("PATCH", { arquivoId: "a1", conteudo: "x".repeat(200_001) }), ctx)).status).toBe(400);
  });
});
