import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
const m = vi.hoisted(() => ({ userId: "u1" as string | null, r: {} as Record<string, any> }));
vi.mock("@/src/lib/ratelimit", () => ({ guard: async () => ({ ok: true }) }));
vi.mock("@/lib/agent/transcript", () => ({ resolveUserId: async () => m.userId }));
vi.mock("@/lib/mercado/flags", () => ({ mercadoCompleto: () => true }));
vi.mock("@/lib/estudo/server", () => ({ prismaDb: async () => ({}) }));
vi.mock("@/lib/studio/storage", () => ({ readStudioFile: "ler", writeStudioFile: "gravar" }));
vi.mock("@/lib/estudo/publicarCurso", () => ({
  slugDoCurso: "slug",
  publicarCurso: (...a: any[]) => m.r.publicarCurso(...a),
  retirarCurso: (...a: any[]) => m.r.retirarCurso(...a),
}));
beforeEach(() => { m.userId = "u1"; m.r = {}; process.env.ESTUDO_ARTEFATO = "1"; process.env.ESTUDO_CURSO = "1"; });
afterEach(() => { delete process.env.ESTUDO_ARTEFATO; delete process.env.ESTUDO_CURSO; });
const req = (method: string, body?: unknown) => new Request("http://x/api/estudo/e1/publicar", { method, body: body === undefined ? undefined : JSON.stringify(body) });
const ctx = { params: { id: "e1" } };
const B = { titulo: "Curso", resumo: "R", precoUsd: 9 };
import { DELETE, POST } from "./route";

describe("/api/estudo/[id]/publicar", () => {
  it("flag desligada = 404 antes de tudo", async () => {
    delete process.env.ESTUDO_CURSO;
    m.r.publicarCurso = vi.fn(); m.r.retirarCurso = vi.fn();
    expect((await POST(req("POST", B), ctx)).status).toBe(404);
    expect((await DELETE(req("DELETE"), ctx)).status).toBe(404);
    expect(m.r.publicarCurso).not.toHaveBeenCalled();
    expect(m.r.retirarCurso).not.toHaveBeenCalled();
  });
  it("sem sessão = 401", async () => {
    m.userId = null;
    expect((await POST(req("POST", B), ctx)).status).toBe(401);
  });
  it("corpo com tipo errado = 400 sem chamar", async () => {
    m.r.publicarCurso = vi.fn();
    for (const b of [undefined, {}, { ...B, titulo: 5 }, { ...B, resumo: null }, { ...B, precoUsd: "9" }]) {
      expect((await POST(req("POST", b), ctx)).status).toBe(400);
    }
    expect(m.r.publicarCurso).not.toHaveBeenCalled();
  });
  it("publica: 201 { slug, versao }, userId da sessão e storage injetado", async () => {
    m.r.publicarCurso = vi.fn(async () => ({ ok: true, slug: "curso-abcd", versao: 2 }));
    const r = await POST(req("POST", { ...B, userId: "outro" }), ctx);
    expect(r.status).toBe(201);
    expect(await r.json()).toEqual({ slug: "curso-abcd", versao: 2 });
    const [, id, u, e, deps] = m.r.publicarCurso.mock.calls[0];
    expect([id, u, e]).toEqual(["e1", "u1", B]);
    expect(deps).toEqual({ ler: "ler", gravar: "gravar", slug: "slug" });
  });
  it("acadêmico = 409 academico (e os outros motivos de 409)", async () => {
    for (const motivo of ["academico", "pendentes", "sem_licoes", "mudou"]) {
      m.r.publicarCurso = vi.fn(async () => ({ ok: false, motivo }));
      const r = await POST(req("POST", B), ctx);
      expect(r.status).toBe(409);
      expect(await r.json()).toEqual({ code: motivo });
    }
  });
  it("arquivo do Studio sumido = 409 { code: arquivo, nome }; erro inesperado da cópia = 500 { code: falha_copia }", async () => {
    m.r.publicarCurso = vi.fn(async () => ({ ok: false, motivo: "arquivo", nome: "figura.png" }));
    let r = await POST(req("POST", B), ctx);
    expect(r.status).toBe(409);
    expect(await r.json()).toEqual({ code: "arquivo", nome: "figura.png" });
    vi.spyOn(console, "error").mockImplementation(() => {});
    m.r.publicarCurso = vi.fn(async () => { throw new Error("disco cheio"); });
    r = await POST(req("POST", B), ctx);
    expect(r.status).toBe(500);
    expect(await r.json()).toEqual({ code: "falha_copia" });
  });
  it("invalido 400, não-dono 403, estranho 404", async () => {
    for (const [motivo, st] of [["invalido", 400], ["sem_permissao", 403], ["nao_existe", 404]] as const) {
      m.r.publicarCurso = vi.fn(async () => ({ ok: false, motivo }));
      expect((await POST(req("POST", B), ctx)).status).toBe(st);
    }
  });
  it("DELETE retira: 200; não-dono 403; sem curso 404", async () => {
    m.r.retirarCurso = vi.fn(async () => ({ ok: true }));
    const r = await DELETE(req("DELETE"), ctx);
    expect(r.status).toBe(200);
    expect(m.r.retirarCurso.mock.calls[0].slice(1)).toEqual(["e1", "u1"]);
    for (const [motivo, st] of [["sem_permissao", 403], ["nao_existe", 404]] as const) {
      m.r.retirarCurso = vi.fn(async () => ({ ok: false, motivo }));
      expect((await DELETE(req("DELETE"), ctx)).status).toBe(st);
    }
  });
});
