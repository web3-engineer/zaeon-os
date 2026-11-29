/** Marketplace na devnet · a carteira Zaeon: criada no 1º uso e abastecida UMA vez pelo tesouro (faucet de reserva). */
import { describe, it, expect, beforeEach, vi } from "vitest";
import { garantirCarteira, tesouro, TOPUP_SOL, type DbCarteira, type DepsCarteira } from "./carteira";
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
  it("sem tesouro → faucet da devnet; tesouro falhou → faucet", async () => {
    expect((await garantirCarteira(db(), U, { ...deps, tesouro: null })).abastecida).toBe("airdrop");
    linhas = [];
    const r = await garantirCarteira(db(), U, { ...deps, enviar: vi.fn(async () => { throw new Error("sem saldo"); }) });
    expect(r.abastecida).toBe("airdrop");
    expect(deps.airdrop).toHaveBeenCalledWith(linhas[0].endereco, 0.5);
  });
  it("os dois falharam → a carteira funciona sem SOL e pode tentar de novo depois", async () => {
    const r = await garantirCarteira(db(), U, { ...deps, enviar: vi.fn(async () => { throw new Error("x"); }), airdrop: vi.fn(async () => { throw new Error("faucet seco"); }) });
    expect(r.abastecida).toBe("falhou");
    expect(linhas[0].abastecidoEm).toBeNull();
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
