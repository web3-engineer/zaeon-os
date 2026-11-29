/**
 * lib/mercado/compra.ts — o CHECKOUT e a COMPRA de um curso na devnet (banco e efeitos por parâmetro).
 *   abrirCheckout: a cotação do momento vira lamports (travada 10 min); 90% autor / 10% Zaeon; reaproveita o checkout
 *                  aberto igual; pra Phantom devolve a MENSAGEM pronta (a carteira dela paga e assina);
 *   pagarComZaeon: o servidor assina com a carteira Zaeon da pessoa;
 *   confirmarCompra: lê a transação na rede (lib/mercado/verificar) — só então "confirmada". Pago depois dos 10 min
 *                  com a transação certa confirma igual (o dinheiro saiu). Gravação CONDICIONAL; assinatura não se reusa.
 */
import { base58, montarMensagem, type Instrucao, type TxParseada } from "@/lib/solana/devnetTx";
import { enderecoValido } from "@/lib/cyber/carteira";
import { PRAZO_CHECKOUT_MS, dividir, memoDaCompra, usdEmLamports } from "./preco";
import { verificarPagamento, type VerificacaoRuim } from "./verificar";

const LAMPORTS = 1_000_000_000;

export type CursoAVenda = { id: string; slug: string; autorId: string; precoUsd: number; status: string; titulo: string };
export type LinhaCompra = {
  id: string; userId: string; cursoAutorId: string; status: string; carteira: string; pagador: string; autorEndereco: string; tesouro: string;
  lamportsTotal?: bigint; lamportsAutor: bigint; lamportsZaeon: bigint; solUsd?: number; precoUsd?: number; assinatura: string | null; expiraEm: Date;
};

export type DbCompra = {
  cursoAutor: { findUnique(a: { where: { slug: string } }): Promise<CursoAVenda | null> };
  compra: {
    findFirst(a: { where: Record<string, unknown> }): Promise<LinhaCompra | null>;
    count(a: { where: Record<string, unknown> }): Promise<number>;
    create(a: { data: Record<string, unknown> }): Promise<LinhaCompra>;
    updateMany(a: { where: Record<string, unknown>; data: Record<string, unknown> }): Promise<{ count: number }>;
  };
};

export const comprou = async (db: Pick<DbCompra, "compra">, userId: string, cursoAutorId: string): Promise<boolean> =>
  (await db.compra.count({ where: { userId, cursoAutorId, status: "confirmada" } })) > 0;

/** as instruções da compra, na ordem: autor, Zaeon, memo */
export const instrucoesDaCompra = (c: Pick<LinhaCompra, "id" | "autorEndereco" | "tesouro" | "lamportsAutor" | "lamportsZaeon">): Instrucao[] => [
  { transferir: { para: c.autorEndereco, lamports: BigInt(c.lamportsAutor) } },
  { transferir: { para: c.tesouro, lamports: BigInt(c.lamportsZaeon) } },
  { memo: memoDaCompra(c.id) },
];

export type Checkout = { ok: true; compraId: string; usd: number; sol: number; lamports: string; expiraEm: string; mensagem?: string };
export type ErroCheckout = "nao_existe" | "ja_comprado" | "proprio" | "sem_cotacao" | "endereco_invalido";

export async function abrirCheckout(
  db: DbCompra,
  e: { userId: string; slug: string; carteira: "zaeon" | "externa"; enderecoExterno?: string; agora?: Date },
  deps: { cotar: () => Promise<{ solUsd: number } | null>; carteiraDe: (userId: string) => Promise<{ endereco: string }>; tesouro: string; blockhash: () => Promise<string> },
): Promise<Checkout | { ok: false; code: ErroCheckout }> {
  const agora = e.agora ?? new Date();
  const curso = await db.cursoAutor.findUnique({ where: { slug: e.slug } });
  if (!curso || curso.status !== "publicado") return { ok: false, code: "nao_existe" };
  if (curso.autorId === e.userId) return { ok: false, code: "proprio" };
  if (await comprou(db, e.userId, curso.id)) return { ok: false, code: "ja_comprado" };
  if (e.carteira === "externa" && !enderecoValido(e.enderecoExterno)) return { ok: false, code: "endereco_invalido" };
  const pagador = e.carteira === "externa" ? e.enderecoExterno! : (await deps.carteiraDe(e.userId)).endereco;

  let c = await db.compra.findFirst({ where: { userId: e.userId, cursoAutorId: curso.id, status: "pendente", carteira: e.carteira, pagador, expiraEm: { gt: agora } } });
  if (!c) {
    const cot = await deps.cotar();
    if (!cot || !(cot.solUsd > 0)) return { ok: false, code: "sem_cotacao" };
    const total = usdEmLamports(curso.precoUsd, cot.solUsd);
    const { autor, zaeon } = dividir(total);
    const autorEndereco = (await deps.carteiraDe(curso.autorId)).endereco;
    c = await db.compra.create({
      data: {
        userId: e.userId, cursoAutorId: curso.id, status: "pendente", carteira: e.carteira, pagador, autorEndereco, tesouro: deps.tesouro,
        lamportsTotal: total, lamportsAutor: autor, lamportsZaeon: zaeon, solUsd: cot.solUsd, precoUsd: curso.precoUsd,
        expiraEm: new Date(agora.getTime() + PRAZO_CHECKOUT_MS),
      },
    });
  }
  const total = BigInt(c.lamportsAutor) + BigInt(c.lamportsZaeon);
  const mensagem = e.carteira === "externa" ? base58(montarMensagem(pagador, await deps.blockhash(), instrucoesDaCompra(c))) : undefined;
  return {
    ok: true, compraId: c.id, usd: curso.precoUsd, sol: Number(total) / LAMPORTS, lamports: String(total), expiraEm: new Date(c.expiraEm).toISOString(),
    ...(mensagem ? { mensagem } : {}),
  };
}

const SEM_SALDO = /insufficient|no record of a prior credit|debit an account/i;

export async function pagarComZaeon(
  db: DbCompra,
  e: { userId: string; compraId: string },
  deps: { semente: (userId: string) => Promise<Uint8Array>; enviar: (semente: Uint8Array, ins: readonly Instrucao[]) => Promise<string> },
): Promise<{ ok: true; assinatura: string } | { ok: false; code: "nao_existe" | "nao_e_zaeon" | "saldo" | "rede" }> {
  const c = await db.compra.findFirst({ where: { id: e.compraId, userId: e.userId } });
  if (!c) return { ok: false, code: "nao_existe" };
  if (c.carteira !== "zaeon") return { ok: false, code: "nao_e_zaeon" };
  if (c.status === "confirmada" && c.assinatura) return { ok: true, assinatura: c.assinatura };
  try {
    const assinatura = await deps.enviar(await deps.semente(e.userId), instrucoesDaCompra(c));
    await db.compra.updateMany({ where: { id: c.id, status: "pendente" }, data: { assinatura } });
    return { ok: true, assinatura };
  } catch (err) {
    return { ok: false, code: SEM_SALDO.test(String((err as Error)?.message)) ? "saldo" : "rede" };
  }
}

export async function confirmarCompra(
  db: DbCompra,
  e: { userId: string; compraId: string; assinatura: string; agora?: Date },
  deps: { buscar: (assinatura: string) => Promise<TxParseada | null> },
): Promise<{ ok: true; status: "confirmada" } | { ok: false; code: VerificacaoRuim | "nao_existe" | "assinatura_usada" | "ja_comprado" }> {
  const agora = e.agora ?? new Date();
  const c = await db.compra.findFirst({ where: { id: e.compraId, userId: e.userId } });
  if (!c) return { ok: false, code: "nao_existe" };
  if (c.status === "confirmada") return { ok: true, status: "confirmada" };
  if (await db.compra.findFirst({ where: { assinatura: e.assinatura, id: { not: c.id } } })) return { ok: false, code: "assinatura_usada" };
  const tx = await deps.buscar(e.assinatura);
  const v = verificarPagamento(tx, { pagador: c.pagador, autor: c.autorEndereco, tesouro: c.tesouro, lamportsAutor: BigInt(c.lamportsAutor), lamportsZaeon: BigInt(c.lamportsZaeon), memo: memoDaCompra(c.id) });
  if (v !== "ok") return { ok: false, code: v };
  if (await comprou(db, e.userId, c.cursoAutorId)) return { ok: false, code: "ja_comprado" };
  const gravou = await db.compra.updateMany({ where: { id: c.id, status: { in: ["pendente", "expirada"] } }, data: { status: "confirmada", assinatura: e.assinatura, confirmadaEm: agora } });
  if (!gravou.count) {
    const agoraLinha = await db.compra.findFirst({ where: { id: c.id } });
    if (agoraLinha?.status !== "confirmada") return { ok: false, code: "nao_existe" };
  }
  return { ok: true, status: "confirmada" };
}
