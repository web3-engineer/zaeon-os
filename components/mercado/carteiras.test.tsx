// @vitest-environment jsdom
/** Marketplace · carteiras do navegador pelo Wallet Standard (Solflare, Backpack…), sem SDK. */
import { describe, it, expect, vi, afterEach } from "vitest";
import { transacaoParaAssinar, carteirasDoPadrao, descobrirCarteiras } from "./carteiras";
import { base58 } from "@/lib/solana/base58";

const MSG = Uint8Array.from([1, 0, 1, 3, 9, 9, 9]);   // cabeçalho: 1 assinatura
const solflare = (over: any = {}) => ({
  name: "Solflare", icon: "data:image/svg+xml;base64,AA==", chains: ["solana:mainnet", "solana:devnet"], accounts: [],
  features: {
    "standard:connect": { connect: vi.fn(async () => ({ accounts: [{ address: "So1f1are1111111111111111111111111111111111", chains: ["solana:devnet"] }] })) },
    "solana:signAndSendTransaction": { signAndSendTransaction: vi.fn(async () => [{ signature: Uint8Array.from([1, 2, 3]) }]) },
  },
  ...over,
});
afterEach(() => vi.restoreAllMocks());

describe("transacaoParaAssinar", () => {
  it("a transação sem assinatura: compact-u16(nº de assinantes) + 64 zeros por assinante + a mensagem", () => {
    const tx = transacaoParaAssinar(base58(MSG));
    expect(tx.length).toBe(1 + 64 + MSG.length);
    expect(tx[0]).toBe(1);
    expect([...tx.slice(1, 65)].every((b) => b === 0)).toBe(true);
    expect([...tx.slice(65)]).toEqual([...MSG]);
  });
});

describe("carteirasDoPadrao", () => {
  it("só as que conectam, assinam+enviam e falam devnet; a Phantom fica de fora (tem o caminho próprio)", () => {
    const ws = [solflare(), solflare({ name: "Phantom" }), solflare({ name: "SóMainnet", chains: ["solana:mainnet"] }), solflare({ name: "SemEnviar", features: { "standard:connect": {} } })];
    expect(carteirasDoPadrao(ws as any).map((c) => c.nome)).toEqual(["Solflare"]);
  });
  it("conecta, assina na DEVNET e devolve a assinatura em base58", async () => {
    const w = solflare();
    const [c] = carteirasDoPadrao([w] as any);
    expect(await c.conectar()).toBe("So1f1are1111111111111111111111111111111111");
    expect(await c.assinarEEnviar(base58(MSG))).toBe(base58(Uint8Array.from([1, 2, 3])));
    const arg = (w.features["solana:signAndSendTransaction"].signAndSendTransaction as any).mock.calls[0][0];
    expect(arg.chain).toBe("solana:devnet");
    expect(arg.account.address).toBe("So1f1are1111111111111111111111111111111111");
    expect([...arg.transaction.slice(65)]).toEqual([...MSG]);
  });
  it("assinar sem conectar antes → erro claro", async () => {
    const [c] = carteirasDoPadrao([solflare()] as any);
    await expect(c.assinarEEnviar(base58(MSG))).rejects.toThrow(/conect/i);
  });
});

describe("descobrirCarteiras", () => {
  it("a carteira que já estava na página responde ao app-ready; a que chega depois se registra", () => {
    const w = solflare();
    const ouvir = (e: Event) => (e as CustomEvent).detail.register(w);
    window.addEventListener("wallet-standard:app-ready", ouvir);
    const achadas = descobrirCarteiras();
    expect(achadas.map((c) => c.nome)).toEqual(["Solflare"]);
    window.removeEventListener("wallet-standard:app-ready", ouvir);
  });
});
