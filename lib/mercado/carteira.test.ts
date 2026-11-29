/** Marketplace na devnet · a carteira Zaeon: criada no 1º uso e abastecida UMA vez pelo tesouro (faucet de reserva). */
import { describe, it, expect, beforeEach, vi } from "vitest";
import { garantirCarteira, enderecoDaCarteira, tesouro, TOPUP_SOL, PRAZO_REABASTECER_MS, type DbCarteira, type DepsCarteira } from "./carteira";
import { base58, novaChave } from "@/lib/solana/devnetTx";

const U = "a".repeat(24);
let linhas: any[];
const db = (): DbCarteira => ({
  cofre: {
    findUnique: async ({ where }) => linhas.find((l) => l.userId === where.userId) ?? null,
    create: async ({ data }) => { if (linhas.some((l) => l.userId === data.userId)) throw new Error("unique userId"); const r = { id: `c${linhas.length}`, abastecidoEm: null, ...data }; linhas.push(r); return r as any; },
    updateMany: async ({ where, data }) => {
      const r = linhas.find((l) => l.id === where.id && (where.abastecidoEm === undefined || l.abastecidoEm === where.abastecidoEm));
      if (!r) return { count: 0 };
      Object.assign(r, data); return { count: 1 };
    },
  },
});
const T = novaChave();
let deps: DepsCarteira;
beforeEach(() => {
  linhas = [];
  deps = {
    enviar: vi.fn(async () => "sigT"), airdrop: vi.fn(async () => "sigA"), saldo: vi.fn(async () => 0.5),
    tesouro: { semente: T.semente, endereco: T.endereco },
    cifrar: (s) => `x:${s}`, decifrar: (s) => s.slice(2),
  };
});

describe("garantirCarteira", () => {
  it("1º uso: cria a carteira e o tesouro manda 0,5 SOL de teste (uma transferência + memo)", async () => {
    const r = await garantirCarteira(db(), U, deps);
    expect(TOPUP_SOL).toBe(0.5);
    expect(r).toMatchObject({ endereco: linhas[0].endereco, saldoSol: 0.5, abastecida: "tesouro", assinatura: "sigT" });
    expect(deps.enviar).toHaveBeenCalledTimes(1);
    expect((deps.enviar as any).mock.calls[0][0]).toEqual(T.semente);
    expect((deps.enviar as any).mock.calls[0][1]).toEqual([{ transferir: { para: linhas[0].endereco, lamports: 500_000_000n } }, { memo: "zaeon:abastecer" }]);
    expect(linhas[0].abastecidoEm).toBeInstanceOf(Date);
  });
  it("2ª vez: já abastecida, não manda de novo", async () => {
    await garantirCarteira(db(), U, deps);
    const r = await garantirCarteira(db(), U, deps);
    expect(r.abastecida).toBe("ja");
    expect(deps.enviar).toHaveBeenCalledTimes(1);
  });
  it("sem tesouro → faucet da devnet; o faucet falhou → tenta de novo na próxima vez", async () => {
    expect((await garantirCarteira(db(), U, { ...deps, tesouro: null })).abastecida).toBe("airdrop");
    expect(deps.airdrop).toHaveBeenCalledWith(linhas[0].endereco, 0.5);
    linhas = [];
    const r = await garantirCarteira(db(), U, { ...deps, tesouro: null, airdrop: vi.fn(async () => { throw new Error("faucet seco"); }) });
    expect(r.abastecida).toBe("falhou");
    expect(linhas[0].abastecidoEm).toBeNull();
  });
  it("o tesouro deu erro (pode ter saído: timeout) → NÃO cai no faucet nem manda de novo logo em seguida", async () => {
    const t0 = new Date("2026-11-29T10:00:00Z");
    const falha = { ...deps, enviar: vi.fn(async () => { throw new Error("timeout"); }), saldo: vi.fn(async () => 0) };
    expect((await garantirCarteira(db(), U, falha, t0)).abastecida).toBe("falhou");
    expect(deps.airdrop).not.toHaveBeenCalled();
    expect(linhas[0].abastecidoEm).toEqual(t0);
    await garantirCarteira(db(), U, falha, new Date(t0.getTime() + 30_000));   // ainda pode cair na rede
    expect(falha.enviar).toHaveBeenCalledTimes(1);
  });
  it("passou o prazo da transação e a carteira continua com 0 SOL → o tesouro tenta de novo (uma vez só)", async () => {
    const t0 = new Date("2026-11-29T10:00:00Z");
    await garantirCarteira(db(), U, { ...deps, enviar: vi.fn(async () => { throw new Error("timeout"); }) }, t0);
    const depois = new Date(t0.getTime() + PRAZO_REABASTECER_MS + 1);
    const d = { ...deps, saldo: vi.fn(async () => 0) };
    const base = db();
    const [a, b] = await Promise.all([garantirCarteira(base, U, d, depois), garantirCarteira(base, U, d, depois)]);
    expect(d.enviar).toHaveBeenCalledTimes(1);
    expect([a.abastecida, b.abastecida].sort()).toEqual(["ja", "tesouro"]);
  });
  it("passou o prazo mas o SOL chegou (o 1º envio caiu) → não manda de novo", async () => {
    const t0 = new Date("2026-11-29T10:00:00Z");
    await garantirCarteira(db(), U, { ...deps, enviar: vi.fn(async () => { throw new Error("timeout"); }) }, t0);
    const d = { ...deps, enviar: vi.fn(async () => "sigT2"), saldo: vi.fn(async () => 0.5) };
    expect((await garantirCarteira(db(), U, d, new Date(t0.getTime() + PRAZO_REABASTECER_MS + 1))).abastecida).toBe("ja");
    expect(d.enviar).not.toHaveBeenCalled();
  });
  it("sem saber o saldo (RPC fora) → não arrisca mandar de novo", async () => {
    const t0 = new Date("2026-11-29T10:00:00Z");
    await garantirCarteira(db(), U, { ...deps, enviar: vi.fn(async () => { throw new Error("timeout"); }) }, t0);
    const d = { ...deps, enviar: vi.fn(async () => "sigT2"), saldo: vi.fn(async () => { throw new Error("rpc"); }) };
    await garantirCarteira(db(), U, d, new Date(t0.getTime() + PRAZO_REABASTECER_MS + 1));
    expect(d.enviar).not.toHaveBeenCalled();
  });
  it("enderecoDaCarteira: cria se faltar, mas NÃO abastece (a carteira do autor no checkout de outra pessoa)", async () => {
    const e = await enderecoDaCarteira(db(), U, deps);
    expect(e).toBe(linhas[0].endereco);
    expect(deps.enviar).not.toHaveBeenCalled();
    expect(deps.airdrop).not.toHaveBeenCalled();
    expect(await enderecoDaCarteira(db(), U, deps)).toBe(e);
  });
  it("duas abas ao mesmo tempo → o tesouro manda uma vez só", async () => {
    const d = db();
    await Promise.all([garantirCarteira(d, U, deps), garantirCarteira(d, U, deps)]);
    expect(deps.enviar).toHaveBeenCalledTimes(1);
  });
  it("tesouro(): da semente base58 do env; sem env → null", () => {
    expect(tesouro({})).toBeNull();
    expect(tesouro({ ZAEON_TESOURO_SEMENTE: base58(T.semente) })?.endereco).toBe(T.endereco);
    expect(tesouro({ ZAEON_TESOURO_SEMENTE: "lixo!" })).toBeNull();
  });
});
