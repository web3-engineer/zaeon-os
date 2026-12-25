/** A entrada do app de computador no NextAuth: só com a chave ligada, o código certo e dentro do limite de tentativas. */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const ID = "64b7f0c2a1b2c3d4e5f60718";
const m = vi.hoisted(() => ({
  trocar: vi.fn(),
  guard: vi.fn(),
  users: { findOne: vi.fn() },
}));
vi.mock("@/src/lib/db", () => ({ clientPromise: Promise.resolve({ db: () => ({ collection: () => m.users }) }) }));
vi.mock("@auth/mongodb-adapter", () => ({ MongoDBAdapter: () => ({}) }));
vi.mock("@/src/lib/ratelimit", () => ({ guard: m.guard }));
vi.mock("@/lib/auth/appLogin", async (orig) => ({ ...(await orig<typeof import("@/lib/auth/appLogin")>()), colecaoApp: async () => ({}), trocarCodigo: m.trocar }));

beforeEach(() => {
  vi.resetModules();
  m.trocar.mockReset(); m.guard.mockReset(); m.users.findOne.mockReset();
  m.guard.mockResolvedValue({ ok: true });
  vi.stubEnv("APP_LOGIN", "1");
});
afterEach(() => vi.unstubAllEnvs());

const carregar = () => import("@/src/lib/auth");

describe("entrarPeloApp", () => {
  it("código e segredo certos devolvem a conta do banco", async () => {
    m.trocar.mockResolvedValue(ID);
    m.users.findOne.mockResolvedValue({ _id: { toString: () => ID }, name: "Ana", email: "ana@zaeon.com", role: "student" });
    const { entrarPeloApp } = await carregar();
    expect(await entrarPeloApp({ codigo: "c", segredo: "s" })).toEqual({ id: ID, name: "Ana", email: "ana@zaeon.com", role: "student" });
    expect(m.trocar).toHaveBeenCalledWith({}, "c", "s");
  });
  it("vale para conta de admin: ela já entrou pelo Google no navegador", async () => {
    m.trocar.mockResolvedValue(ID);
    m.users.findOne.mockResolvedValue({ _id: { toString: () => ID }, name: "Dono", email: "dono@zaeon.com", role: "super_admin" });
    const { entrarPeloApp } = await carregar();
    expect((await entrarPeloApp({ codigo: "c", segredo: "s" }))?.role).toBe("super_admin");
  });
  it("troca recusada, id estranho ou conta apagada não entram", async () => {
    const { entrarPeloApp } = await carregar();
    m.trocar.mockResolvedValue(null);
    expect(await entrarPeloApp({ codigo: "c", segredo: "s" })).toBeNull();
    m.trocar.mockResolvedValue("não é um id");
    expect(await entrarPeloApp({ codigo: "c", segredo: "s" })).toBeNull();
    m.trocar.mockResolvedValue(ID);
    m.users.findOne.mockResolvedValue(null);
    expect(await entrarPeloApp({ codigo: "c", segredo: "s" })).toBeNull();
    expect(await entrarPeloApp(undefined)).toBeNull();
  });
  it("com a chave desligada não entra nem consulta o código", async () => {
    vi.stubEnv("APP_LOGIN", "");
    const { entrarPeloApp } = await carregar();
    expect(await entrarPeloApp({ codigo: "c", segredo: "s" })).toBeNull();
    expect(m.trocar).not.toHaveBeenCalled();
  });
  it("acima do limite de tentativas não gasta o código", async () => {
    m.guard.mockResolvedValue({ ok: false, response: {} });
    const { entrarPeloApp } = await carregar();
    expect(await entrarPeloApp({ codigo: "c", segredo: "s" }, { headers: { "x-forwarded-for": "1.2.3.4" } })).toBeNull();
    expect(m.trocar).not.toHaveBeenCalled();
    const req = m.guard.mock.calls[0][0] as Request;
    expect(req.headers.get("x-forwarded-for")).toBe("1.2.3.4");
    expect(m.guard.mock.calls[0].slice(1)).toEqual(["app-trocar", "login-app"]);
  });
  it("o limitador fora do ar não derruba a entrada", async () => {
    m.guard.mockRejectedValue(new Error("redis"));
    m.trocar.mockResolvedValue(ID);
    m.users.findOne.mockResolvedValue({ _id: { toString: () => ID }, email: "ana@zaeon.com" });
    const { entrarPeloApp } = await carregar();
    expect((await entrarPeloApp({ codigo: "c", segredo: "s" }))?.email).toBe("ana@zaeon.com");
  });
});

describe("o provedor \"app\" do NextAuth", () => {
  // o NextAuth guarda o id que a gente escolheu em `options.id` e só junta os dois na hora de atender
  const ids = async () => (await carregar()).authOptions.providers.map((p) => (p as { options?: { id?: string } }).options?.id ?? p.id);
  it("existe só com APP_LOGIN=1", async () => {
    expect(await ids()).toContain("app");
    vi.resetModules();
    vi.stubEnv("APP_LOGIN", "");
    expect(await ids()).toEqual(["google", "credentials"]);
  });
});
