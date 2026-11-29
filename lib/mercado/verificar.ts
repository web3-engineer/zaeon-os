/**
 * lib/mercado/verificar.ts — a CONFERÊNCIA on-chain do pagamento (PURA, sobre o getTransaction em jsonParsed).
 * O curso só libera se: a transação existe na devnet e não falhou; quem pagou a taxa (a 1ª conta, que assina) é o
 * pagador do checkout; as transferências do pagador somam ≥ a parte do autor pro autor e ≥ a da Zaeon pro tesouro; e há
 * UM memo só, IGUAL ao desta compra (uma transação paga uma compra — dois memos ou dois ids não valem).
 */
import type { TxParseada } from "@/lib/solana/devnetTx";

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
