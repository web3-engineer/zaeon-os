/** Marketplace na devnet · a CONFERÊNCIA on-chain: só libera o curso se a transação pagou o certo, pra quem é certo. */
import { describe, it, expect } from "vitest";
import { verificarPagamento } from "./verificar";

const PAG = "Pag1111111111111111111111111111111111111111", AUT = "Aut1111111111111111111111111111111111111111", TES = "Tes1111111111111111111111111111111111111111";
export const txDe = (o: { pagador?: string; autor?: number; zaeon?: number; memo?: string; err?: unknown; aut?: string; tes?: string } = {}) => ({
  meta: { err: o.err ?? null },
  transaction: {
    message: {
      accountKeys: [{ pubkey: o.pagador ?? PAG, signer: true }, { pubkey: o.aut ?? AUT, signer: false }, { pubkey: o.tes ?? TES, signer: false }],
      instructions: [
        { program: "system", parsed: { type: "transfer", info: { source: o.pagador ?? PAG, destination: o.aut ?? AUT, lamports: o.autor ?? 112_500_000 } } },
        { program: "system", parsed: { type: "transfer", info: { source: o.pagador ?? PAG, destination: o.tes ?? TES, lamports: o.zaeon ?? 12_500_000 } } },
        { program: "spl-memo", parsed: o.memo ?? "zaeon:compra:abc" },
      ],
    },
  },
});
const esperado = { pagador: PAG, autor: AUT, tesouro: TES, lamportsAutor: 112_500_000n, lamportsZaeon: 12_500_000n, memo: "zaeon:compra:abc" };

describe("verificarPagamento", () => {
  it("90/10 + memo certos → ok", () => expect(verificarPagamento(txDe(), esperado)).toBe("ok"));
  it("não achou na devnet → nao_encontrada", () => expect(verificarPagamento(null, esperado)).toBe("nao_encontrada"));
  it("falhou na rede → falhou_na_rede", () => expect(verificarPagamento(txDe({ err: { InstructionError: [0, "x"] } }), esperado)).toBe("falhou_na_rede"));
  it("outra pessoa pagou → pagador_errado", () => expect(verificarPagamento(txDe({ pagador: "Out1111111111111111111111111111111111111111" }), esperado)).toBe("pagador_errado"));
  it("1 lamport a menos pro autor → valor_errado", () => expect(verificarPagamento(txDe({ autor: 112_499_999 }), esperado)).toBe("valor_errado"));
  it("10% da Zaeon faltando → valor_errado", () => expect(verificarPagamento(txDe({ zaeon: 0 }), esperado)).toBe("valor_errado"));
  it("memo de outra compra → memo_errado", () => expect(verificarPagamento(txDe({ memo: "zaeon:compra:outra" }), esperado)).toBe("memo_errado"));
});

describe("revisão · uma transação, uma compra", () => {
  const base = txDe();
  const comMemos = (...memos: string[]) => ({ ...base, transaction: { message: { ...base.transaction.message, instructions: [...base.transaction.message.instructions.slice(0, 2), ...memos.map((m) => ({ program: "spl-memo", parsed: m }))] } } });
  it("dois memos (duas compras na mesma transação) → memo_errado", () => {
    expect(verificarPagamento(comMemos("zaeon:compra:abc", "zaeon:compra:outra") as any, esperado)).toBe("memo_errado");
  });
  it("um memo com dois ids → memo_errado; só espaços em volta → ok", () => {
    expect(verificarPagamento(comMemos("zaeon:compra:abc zaeon:compra:outra") as any, esperado)).toBe("memo_errado");
    expect(verificarPagamento(comMemos("  zaeon:compra:abc ") as any, esperado)).toBe("ok");
  });
});
