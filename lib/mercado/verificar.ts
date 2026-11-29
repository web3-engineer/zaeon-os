/**
 * lib/mercado/verificar.ts — a CONFERÊNCIA on-chain do pagamento (PURA, sobre o getTransaction em jsonParsed).
 * O curso só libera se: a transação existe na devnet e não falhou; quem pagou a taxa (a 1ª conta, que assina) é o
 * pagador do checkout; as transferências do pagador somam ≥ a parte do autor pro autor e ≥ a da Zaeon pro tesouro; e há
 * UM memo só, IGUAL ao desta compra (uma transação paga uma compra — dois memos ou dois ids não valem).
 */
import { deBase58, type TxParseada } from "@/lib/solana/devnetTx";
import { discriminador, reciboDa } from "./programa";

export type Verificacao = "ok" | "nao_encontrada" | "falhou_na_rede" | "pagador_errado" | "valor_errado" | "memo_errado";
export type VerificacaoRuim = Exclude<Verificacao, "ok">;

type Ins = { program?: string; parsed?: unknown };

export function verificarPagamento(
  tx: TxParseada | null,
  e: { pagador: string; autor: string; tesouro: string; lamportsAutor: bigint; lamportsZaeon: bigint; memo: string },
): Verificacao {
  if (!tx) return "nao_encontrada";
  if (!tx.meta || tx.meta.err) return "falhou_na_rede";
  const contas = tx.transaction?.message?.accountKeys ?? [];
  if (contas[0]?.pubkey !== e.pagador || !contas[0]?.signer) return "pagador_errado";
  const ins = (tx.transaction?.message?.instructions ?? []) as Ins[];
  const recebido = new Map<string, bigint>();
  const memos: string[] = [];
  for (const i of ins) {
    if (i.program === "system") {
      const p = i.parsed as { type?: string; info?: { source?: string; destination?: string; lamports?: number } } | undefined;
      if (p?.type === "transfer" && p.info?.source === e.pagador && p.info.destination && typeof p.info.lamports === "number") {
        recebido.set(p.info.destination, (recebido.get(p.info.destination) ?? 0n) + BigInt(p.info.lamports));
      }
    } else if (i.program === "spl-memo") {
      memos.push(typeof i.parsed === "string" ? i.parsed.trim() : "");
    }
  }
  if ((recebido.get(e.autor) ?? 0n) < e.lamportsAutor || (recebido.get(e.tesouro) ?? 0n) < e.lamportsZaeon) return "valor_errado";
  if (memos.length !== 1 || memos[0] !== e.memo) return "memo_errado";
  return "ok";
}

/**
 * A conferência de uma compra paga pelo PROGRAMA zaeon_mercado (Compra.programa preenchido). Além do que vale pro caminho
 * antigo (a transação existe, não falhou, o pagador é a 1ª conta e assina): UMA chamada ao programa, com o
 * discriminador do tipo e o id DESTA compra (senão `memo_errado` — o papel que o memo tinha) e total ≥ o do checkout;
 * as contas são as do checkout, inclusive o recibo PDA desta compra (`recibo_errado`); e as transferências INTERNAS do
 * pagador DENTRO dessa chamada pagaram autor e tesouro pelo menos o esperado.
 */
export type VerificacaoPrograma = Verificacao | "recibo_errado";
type InsPrograma = { programId?: string; accounts?: string[]; data?: string };
type InsInterna = { program?: string; parsed?: { type?: string; info?: { source?: string; destination?: string; lamports?: number } } };

export function verificarPrograma(
  tx: TxParseada | null,
  e: { programa: string; pagador: string; autor: string; tesouro: string; lamportsAutor: bigint; lamportsZaeon: bigint; compraId: string; tipo: "curso" | "item" },
): VerificacaoPrograma {
  if (!tx) return "nao_encontrada";
  if (!tx.meta || tx.meta.err) return "falhou_na_rede";
  const contas = tx.transaction?.message?.accountKeys ?? [];
  if (contas[0]?.pubkey !== e.pagador || !contas[0]?.signer) return "pagador_errado";
  const todas = (tx.transaction?.message?.instructions ?? []) as InsPrograma[];
  const indices = todas.flatMap((i, n) => (i.programId === e.programa ? [n] : []));
  if (indices.length !== 1) return "memo_errado";
  const ch = todas[indices[0]];
  let d: Uint8Array;
  try { d = deBase58(ch.data ?? ""); } catch { return "memo_errado"; }
  const disc = discriminador(e.tipo === "curso" ? "comprar_curso" : "comprar_item");
  if (d.length !== 28 || disc.some((b, i) => d[i] !== b) || Buffer.from(d.subarray(8, 20)).toString("hex") !== e.compraId.toLowerCase()) return "memo_errado";
  const total = Buffer.from(d.subarray(20, 28)).readBigUInt64LE();
  if (total < e.lamportsAutor + e.lamportsZaeon) return "valor_errado";
  const acc = ch.accounts ?? [];
  const [autor, tesouro, recibo] = e.tipo === "curso" ? [acc[1], acc[2], acc[3]] : [e.tesouro, acc[1], acc[2]];
  if (acc[0] !== e.pagador || autor !== e.autor || tesouro !== e.tesouro) return "valor_errado";
  if (recibo !== reciboDa(e.pagador, e.compraId, e.programa)) return "recibo_errado";
  // o que de fato saiu do pagador, por destino (as CPIs do programa aparecem como instruções internas)
  const recebido = new Map<string, bigint>();
  const internas = (tx.meta.innerInstructions ?? []).filter((g) => g.index === indices[0]).flatMap((g) => (g.instructions ?? []) as InsInterna[]);
  for (const i of internas) {
    const p = i.parsed;
    if (i.program === "system" && p?.type === "transfer" && p.info?.source === e.pagador && p.info.destination && typeof p.info.lamports === "number") {
      recebido.set(p.info.destination, (recebido.get(p.info.destination) ?? 0n) + BigInt(p.info.lamports));
    }
  }
  const devido = new Map<string, bigint>();
  devido.set(e.autor, (devido.get(e.autor) ?? 0n) + e.lamportsAutor);
  devido.set(e.tesouro, (devido.get(e.tesouro) ?? 0n) + e.lamportsZaeon);
  for (const [quem, quanto] of devido) if ((recebido.get(quem) ?? 0n) < quanto) return "valor_errado";
  return "ok";
}
