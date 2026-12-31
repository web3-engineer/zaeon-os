/** POST /api/auth/app/codigo: só com a chave ligada, com sessão, do próprio site e com desafio no formato. */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const m = vi.hoisted(() => ({
  sessao: vi.fn(), guard: vi.fn(), criar: vi.fn(), users: { findOne: vi.fn() },
}));
vi.mock("next-auth", () => ({ getServerSession: m.sessao }));
vi.mock("@/src/lib/auth", () => ({ authOptions: {} }));
vi.mock("@/src/lib/db", () => ({ clientPromise: Promise.resolve({ db: () => ({ collection: () => m.users }) }) }));
vi.mock("@/src/lib/ratelimit", () => ({ guard: m.guard }));
vi.mock("@/lib/auth/appLogin", async (orig) => ({ ...(await orig<typeof import("@/lib/auth/appLogin")>()), colecaoApp: async () => ({}), criarCodigo: m.criar }));
import { POST } from "./route";

const DESAFIO = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";
const pedir = (corpo: unknown, headers: Record<string, string> = {}) =>
  POST(new Request("https://zaeon.com.br/api/auth/app/codigo", { method: "POST", headers: { host: "zaeon.com.br", origin: "https://zaeon.com.br", ...headers }, body: JSON.stringify(corpo) }));

beforeEach(() => {
  for (const f of [m.sessao, m.guard, m.criar, m.users.findOne]) f.mockReset();
  vi.stubEnv("APP_LOGIN", "1");
  m.sessao.mockResolvedValue({ user: { email: "ana@zaeon.com" } });
  m.guard.mockResolvedValue({ ok: true });
  m.users.findOne.mockResolvedValue({ _id: { toString: () => "u1" } });
  m.criar.mockResolvedValue("codigo-novo");
});
afterEach(() => vi.unstubAllEnvs());

describe("POST /api/auth/app/codigo", () => {
  it("devolve o código da conta da sessão, sem cache", async () => {
    const r = await pedir({ desafio: DESAFIO });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true, codigo: "codigo-novo" });
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(m.users.findOne.mock.calls[0][0]).toEqual({ email: "ana@zaeon.com" });
    expect(m.criar).toHaveBeenCalledWith({}, "u1", DESAFIO);
    expect(m.guard.mock.calls[0].slice(1)).toEqual(["app-codigo", "login-app"]);
  });
  it("com a chave desligada a rota não existe", async () => {
    vi.stubEnv("APP_LOGIN", "");
    expect((await pedir({ desafio: DESAFIO })).status).toBe(404);
    expect(m.sessao).not.toHaveBeenCalled();
  });
  it("sem sessão não cria código", async () => {
    m.sessao.mockResolvedValue(null);
    expect((await pedir({ desafio: DESAFIO })).status).toBe(401);
    expect(m.criar).not.toHaveBeenCalled();
  });
  it("pedido vindo de outro site é recusado", async () => {
    expect((await pedir({ desafio: DESAFIO }, { origin: "https://evil.io" })).status).toBe(403);
    expect((await pedir({ desafio: DESAFIO }, { origin: "null" })).status).toBe(403);
    expect(m.criar).not.toHaveBeenCalled();
  });
  it("atrás do proxy, vale o endereço público", async () => {
    expect((await pedir({ desafio: DESAFIO }, { host: "web:3000", "x-forwarded-host": "zaeon.com.br" })).status).toBe(200);
  });
  it("desafio fora do formato ou corpo que não é JSON dão 400", async () => {
    expect((await pedir({ desafio: "curto" })).status).toBe(400);
    expect((await pedir({ desafio: { $ne: "" } })).status).toBe(400);
    expect((await pedir({})).status).toBe(400);
    expect(m.criar).not.toHaveBeenCalled();
  });
  it("acima de 5 pedidos por minuto devolve o 429 do limitador", async () => {
    m.guard.mockResolvedValue({ ok: false, response: new Response(null, { status: 429 }) });
    expect((await pedir({ desafio: DESAFIO })).status).toBe(429);
    expect(m.criar).not.toHaveBeenCalled();
  });
  it("sessão de conta que não está mais no banco não recebe código", async () => {
    m.users.findOne.mockResolvedValue(null);
    expect((await pedir({ desafio: DESAFIO })).status).toBe(401);
  });
  it("banco fora do ar dá 500 sem vazar o erro", async () => {
    m.users.findOne.mockRejectedValue(new Error("mongodb://segredo"));
    const r = await pedir({ desafio: DESAFIO });
    expect(r.status).toBe(500);
    expect(await r.text()).not.toContain("segredo");
  });
});
