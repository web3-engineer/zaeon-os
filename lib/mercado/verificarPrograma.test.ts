/**
 * Marketplace · a conferência de uma compra paga pelo PROGRAMA zaeon_mercado: a transação existe e não falhou, o
 * pagador assina, há UMA chamada ao programa com o discriminador do tipo, o id DESTA compra e o total; as contas são as
 * do checkout (autor, tesouro, o recibo PDA desta compra); e as transferências internas pagaram o esperado.
 */
import { describe, it, expect } from "vitest";
import { verificarPrograma } from "./verificar";
import { discriminador, reciboDa, TESOURO_DO_PROGRAMA } from "./programa";
import { base58, novaChave, PROGRAMA_SISTEMA } from "@/lib/solana/devnetTx";

const PROG = "9kNZtQXrRFap2qQa7Y4Ra2ML8tagkjG1yUTM9M1AFg2V";
const ID = "654f1a2b3c4d5e6f708192a3", OUTRO = "aaaaaaaaaaaaaaaaaaaaaaaa";
const PAG = novaChave().endereco, AUT = novaChave().endereco, TES = TESOURO_DO_PROGRAMA;

const dados = (nome: string, id: string, total: bigint) => { const t = Buffer.alloc(8); t.writeBigUInt64LE(total); return base58(Uint8Array.from([...discriminador(nome), ...Buffer.from(id, "hex"), ...t])); };
const tr = (para: string, lamports: number, de = PAG) => ({ program: "system", programId: PROGRAMA_SISTEMA, parsed: { type: "transfer", info: { source: de, destination: para, lamports } } });

function txCurso(o: { id?: string; total?: bigint; nome?: string; recibo?: string; tes?: string; aut?: string; autor?: number; zaeon?: number; err?: unknown; duas?: boolean; pagador?: string } = {}) {
  const id = o.id ?? ID;
  const ix = { programId: PROG, accounts: [o.pagador ?? PAG, o.aut ?? AUT, o.tes ?? TES, o.recibo ?? reciboDa(o.pagador ?? PAG, id, PROG), PROGRAMA_SISTEMA], data: dados(o.nome ?? "comprar_curso", id, o.total ?? 125_000_000n) };
  return {
    meta: {
      err: o.err ?? null,
      innerInstructions: [{ index: 0, instructions: [tr(o.aut ?? AUT, o.autor ?? 112_500_000, o.pagador ?? PAG), tr(o.tes ?? TES, o.zaeon ?? 12_500_000, o.pagador ?? PAG), { program: "system", parsed: { type: "createAccount", info: { source: PAG, newAccount: "x", lamports: 1_600_000 } } }] }],
    },
    transaction: { message: { accountKeys: [{ pubkey: o.pagador ?? PAG, signer: true }], instructions: o.duas ? [ix, ix] : [ix] } },
  } as any;
}
const esperado = { programa: PROG, pagador: PAG, autor: AUT, tesouro: TES, lamportsAutor: 112_500_000n, lamportsZaeon: 12_500_000n, compraId: ID, tipo: "curso" as const };

describe("verificarPrograma", () => {
  it("curso certo → ok", () => expect(verificarPrograma(txCurso(), esperado)).toBe("ok"));
  it("não achou / falhou na rede / outro pagador", () => {
    expect(verificarPrograma(null, esperado)).toBe("nao_encontrada");
    expect(verificarPrograma(txCurso({ err: { InstructionError: [0, { Custom: 6003 }] } }), esperado)).toBe("falhou_na_rede");
    expect(verificarPrograma(txCurso({ pagador: novaChave().endereco }), esperado)).toBe("pagador_errado");
  });
  it("a chamada é de OUTRA compra (id) → memo_errado; de outro tipo → memo_errado; duas chamadas → memo_errado", () => {
    expect(verificarPrograma(txCurso({ id: OUTRO }), esperado)).toBe("memo_errado");
    expect(verificarPrograma(txCurso({ nome: "comprar_item" }), esperado)).toBe("memo_errado");
    expect(verificarPrograma(txCurso({ duas: true }), esperado)).toBe("memo_errado");
  });
  it("recibo de outra compra → recibo_errado", () => {
    expect(verificarPrograma(txCurso({ recibo: reciboDa(PAG, OUTRO, PROG) }), esperado)).toBe("recibo_errado");
    expect(verificarPrograma(txCurso({ recibo: reciboDa(AUT, ID, PROG) }), esperado)).toBe("recibo_errado");   // mesmo id, outro comprador
  });
  it("total menor, autor ou tesouro trocados, transferência interna a menos → valor_errado", () => {
    expect(verificarPrograma(txCurso({ total: 124_999_999n }), esperado)).toBe("valor_errado");
    const outro = novaChave().endereco;
    expect(verificarPrograma(txCurso({ aut: outro }), esperado)).toBe("valor_errado");
    expect(verificarPrograma(txCurso({ tes: outro }), esperado)).toBe("valor_errado");
    expect(verificarPrograma(txCurso({ autor: 112_499_999 }), esperado)).toBe("valor_errado");
  });
  it("só contam as transferências internas DA chamada ao programa (não as de outra instrução da transação)", () => {
    const t = txCurso();
    const outra = { programId: novaChave().endereco, accounts: [PAG], data: "" };
    t.transaction.message.instructions = [outra, t.transaction.message.instructions[0]];
    expect(verificarPrograma(t, esperado)).toBe("valor_errado");   // as internas estão no índice 0 (a outra)
    t.meta.innerInstructions[0].index = 1;
    expect(verificarPrograma(t, esperado)).toBe("ok");
  });
  it("sem chamada ao programa (só transferências, o caminho antigo) → memo_errado", () => {
    const t = txCurso(); t.transaction.message.instructions = [tr(AUT, 112_500_000), tr(TES, 12_500_000)];
    expect(verificarPrograma(t, esperado)).toBe("memo_errado");
  });
  it("item: contas comprador, tesouro, recibo, sistema; tudo pro tesouro → ok", () => {
    const t = {
      meta: { err: null, innerInstructions: [{ index: 0, instructions: [tr(TES, 250_000_000)] }] },
      transaction: { message: { accountKeys: [{ pubkey: PAG, signer: true }], instructions: [{ programId: PROG, accounts: [PAG, TES, reciboDa(PAG, ID, PROG), PROGRAMA_SISTEMA], data: dados("comprar_item", ID, 250_000_000n) }] } },
    } as any;
    const e = { ...esperado, autor: TES, lamportsAutor: 0n, lamportsZaeon: 250_000_000n, tipo: "item" as const };
    expect(verificarPrograma(t, e)).toBe("ok");
    expect(verificarPrograma(t, { ...e, lamportsZaeon: 250_000_001n })).toBe("valor_errado");
  });
});
