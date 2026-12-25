/** A ponte de login do app: o código vale uma vez, 60 s, e só com o segredo de quem pediu. */
import { describe, it, expect, afterEach, vi } from "vitest";
import {
  VALIDADE_MS, appLoginLigado, codigoValido, criarCodigo, desafioDe, desafioValido, novoCodigo, resumoDoCodigo, segredoValido, trocarCodigo,
  type ColecaoApp,
} from "./appLogin";

/** a coleção em memória */
function colecao() {
  const docs: { hash: string; userId: string; desafio: string; expiraEm: Date }[] = [];
  const c: ColecaoApp = {
    async deleteMany(f) { for (let i = docs.length - 1; i >= 0; i--) if (docs[i].userId === f.userId) docs.splice(i, 1); },
    async insertOne(d) { docs.push(d); },
    async findOneAndDelete(f) { const i = docs.findIndex((d) => d.hash === f.hash); return i < 0 ? null : docs.splice(i, 1)[0]; },
  };
  return { c, docs };
}
const T0 = 1_000_000_000;
const SEGREDO = "s".repeat(43), OUTRO = "x".repeat(43);
const DESAFIO = desafioDe(SEGREDO);

afterEach(() => vi.unstubAllEnvs());

describe("formatos", () => {
  it("o desafio é o SHA-256 do segredo em base64url (43 letras) — o vetor do RFC 7636", () => {
    expect(desafioDe("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
    expect(desafioValido(DESAFIO)).toBe(true);
  });
  it("recusa o que não tem o formato", () => {
    for (const ruim of ["", "curto", "a".repeat(44), "a".repeat(42) + "+", "a".repeat(42) + "/", null, undefined, 7, { $ne: "" }]) {
      expect(desafioValido(ruim)).toBe(false);
      expect(codigoValido(ruim)).toBe(false);
    }
    expect(segredoValido("a".repeat(42))).toBe(false);
    expect(segredoValido("a".repeat(129))).toBe(false);
    expect(segredoValido({ $gt: "" })).toBe(false);
    expect(segredoValido("a".repeat(128))).toBe(true);
  });
  it("cada código novo é diferente e tem o formato", () => {
    const a = novoCodigo(), b = novoCodigo();
    expect(a).not.toBe(b);
    expect(codigoValido(a)).toBe(true);
  });
  it("a chave nasce desligada e só liga com APP_LOGIN=1", () => {
    vi.stubEnv("APP_LOGIN", "");
    expect(appLoginLigado()).toBe(false);
    vi.stubEnv("APP_LOGIN", "true");
    expect(appLoginLigado()).toBe(false);
    vi.stubEnv("APP_LOGIN", "1");
    expect(appLoginLigado()).toBe(true);
  });
});

describe("criarCodigo", () => {
  it("guarda só o resumo do código, com a conta, o desafio e 60 s de prazo", async () => {
    const { c, docs } = colecao();
    const codigo = await criarCodigo(c, "u1", DESAFIO, T0);
    expect(codigoValido(codigo)).toBe(true);
    expect(docs).toEqual([{ hash: resumoDoCodigo(codigo!), userId: "u1", desafio: DESAFIO, expiraEm: new Date(T0 + VALIDADE_MS) }]);
    expect(JSON.stringify(docs)).not.toContain(codigo!);
    expect(VALIDADE_MS).toBe(60_000);
  });
  it("sem conta ou com desafio fora do formato, não cria nada", async () => {
    const { c, docs } = colecao();
    expect(await criarCodigo(c, "", DESAFIO, T0)).toBeNull();
    expect(await criarCodigo(c, "u1", "não é um desafio", T0)).toBeNull();
    expect(docs).toHaveLength(0);
  });
  it("um código por conta: pedir outro apaga o anterior (e não mexe no de outra conta)", async () => {
    const { c, docs } = colecao();
    const velho = await criarCodigo(c, "u1", DESAFIO, T0);
    await criarCodigo(c, "u2", DESAFIO, T0);
    const novo = await criarCodigo(c, "u1", DESAFIO, T0 + 5);
    expect(docs.map((d) => d.userId).sort()).toEqual(["u1", "u2"]);
    expect(await trocarCodigo(c, velho, SEGREDO, T0 + 10)).toBeNull();
    expect(await trocarCodigo(c, novo, SEGREDO, T0 + 10)).toBe("u1");
  });
});

describe("trocarCodigo", () => {
  it("código + segredo certos devolvem a conta — uma vez só", async () => {
    const { c, docs } = colecao();
    const codigo = await criarCodigo(c, "u1", DESAFIO, T0);
    expect(await trocarCodigo(c, codigo, SEGREDO, T0 + 1000)).toBe("u1");
    expect(docs).toHaveLength(0);
    expect(await trocarCodigo(c, codigo, SEGREDO, T0 + 2000)).toBeNull();
  });
  it("quem tem o código mas não o segredo não entra — e a tentativa gasta o código", async () => {
    const { c } = colecao();
    const codigo = await criarCodigo(c, "u1", DESAFIO, T0);
    expect(await trocarCodigo(c, codigo, OUTRO, T0 + 1000)).toBeNull();
    expect(await trocarCodigo(c, codigo, SEGREDO, T0 + 2000)).toBeNull();
  });
  it("o código de uma conta não entra com o segredo de outro app", async () => {
    const { c } = colecao();
    await criarCodigo(c, "u1", DESAFIO, T0);
    const doAtacante = await criarCodigo(c, "atacante", desafioDe(OUTRO), T0);
    expect(await trocarCodigo(c, doAtacante, SEGREDO, T0 + 1000)).toBeNull();
  });
  it("depois de 60 s não vale mais", async () => {
    const { c } = colecao();
    const a = await criarCodigo(c, "u1", DESAFIO, T0);
    expect(await trocarCodigo(c, a, SEGREDO, T0 + VALIDADE_MS)).toBeNull();
    const b = await criarCodigo(c, "u1", DESAFIO, T0);
    expect(await trocarCodigo(c, b, SEGREDO, T0 + VALIDADE_MS - 1)).toBe("u1");
  });
  it("entrada fora do formato nem chega ao banco", async () => {
    const c = { deleteMany: vi.fn(), insertOne: vi.fn(), findOneAndDelete: vi.fn() } as unknown as ColecaoApp;
    expect(await trocarCodigo(c, { $ne: "" }, SEGREDO)).toBeNull();
    expect(await trocarCodigo(c, "a".repeat(43), { $ne: "" })).toBeNull();
    expect(await trocarCodigo(c, "", "")).toBeNull();
    expect(await trocarCodigo(c, undefined, undefined)).toBeNull();
    expect(c.findOneAndDelete).not.toHaveBeenCalled();
  });
});
