/**
 * lib/mercado/compra.ts — o CHECKOUT e a COMPRA na devnet (banco e efeitos por parâmetro): um CURSO DE AUTOR (90% autor
 * / 10% Zaeon) ou um ITEM do catálogo pago (lib/mercado/catalogoPago: 100% pro tesouro, uma transferência só).
 *   abrirCheckout: a cotação do momento vira lamports (travada 10 min); reaproveita o checkout
 *                  aberto igual; pra Phantom devolve a MENSAGEM pronta (a carteira dela paga e assina);
 *   pagarComZaeon: o servidor assina com a carteira Zaeon da pessoa. A transação é ASSINADA antes de sair e a
 *                  assinatura é gravada (condicional) ANTES do envio: clicar de novo, outra aba ou um timeout que na
 *                  verdade entrou devolvem a MESMA assinatura — nunca uma segunda cobrança. Não paga checkout vencido nem
 *                  curso que a pessoa já tem;
 *   confirmarCompra: lê a transação na rede (lib/mercado/verificar) — só então "confirmada". Pago depois dos 10 min
 *                  com a transação certa confirma igual (o dinheiro saiu). A assinatura que ainda não apareceu fica
 *                  GUARDADA na compra, e o próximo checkout dessa pessoa nesse curso confere ela antes de cobrar de novo.
 */
import { base58, montarMensagem, type Instrucao, type TxParseada } from "@/lib/solana/devnetTx";
import { enderecoValido } from "@/lib/cyber/carteira";
import { PRAZO_CHECKOUT_MS, dividir, memoDaCompra, usdEmLamports } from "./preco";
import { verificarPagamento, verificarPrograma, type VerificacaoRuim } from "./verificar";
import { TESOURO_DO_PROGRAMA, instrucaoComprarCurso, instrucaoComprarItem } from "./programa";

const LAMPORTS = 1_000_000_000;

export type CursoAVenda = { id: string; slug: string; autorId: string; precoUsd: number; status: string; titulo: string };
export type LinhaCompra = {
  id: string; userId: string; cursoAutorId?: string | null; itemId?: string | null; cursoEstudoId?: string | null; status: string; carteira: string; pagador: string; autorEndereco: string; tesouro: string;
  lamportsTotal?: bigint; lamportsAutor: bigint; lamportsZaeon: bigint; solUsd?: number; precoUsd?: number; assinatura: string | null; expiraEm: Date;
  pagaEm?: Date | null;
  /** o PROGRAMA zaeon_mercado em que a compra nasceu (congelado); vazio = o caminho antigo (System + memo) */
  programa?: string | null;
};

/** a transação já assinada (a assinatura existe antes de sair) e o envio */
export type Preparada = { assinatura: string; transmitir: () => Promise<void> };
/** quanto esperar uma transação enviada aparecer antes de considerar que ela não entrou (o blockhash vence em ~1 min) */
export const ESPERA_TX_MS = 2 * 60_000;

export type DbCompra = {
  /** o curso do ESTUDO revisado (publicado pelo dono do estudo; a compra paga 90/10 pra ele) */
  cursoEstudo: { findUnique(a: { where: { slug: string } }): Promise<CursoAVenda | null> };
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

export const comprouItem = async (db: Pick<DbCompra, "compra">, userId: string, itemId: string): Promise<boolean> =>
  (await db.compra.count({ where: { userId, itemId, status: "confirmada" } })) > 0;

export const comprouCursoEstudo = async (db: { compra: Pick<DbCompra["compra"], "count"> }, userId: string, cursoEstudoId: string): Promise<boolean> =>
  (await db.compra.count({ where: { userId, cursoEstudoId, status: "confirmada" } })) > 0;

type Chave = { cursoAutorId: string } | { itemId: string } | { cursoEstudoId: string };
/** o que a compra compra: o curso de autor, o item do catálogo OU o curso do estudo */
const chaveDe = (c: Pick<LinhaCompra, "cursoAutorId" | "itemId" | "cursoEstudoId">): Chave =>
  c.itemId ? { itemId: c.itemId } : c.cursoEstudoId ? { cursoEstudoId: c.cursoEstudoId } : { cursoAutorId: c.cursoAutorId ?? "" };
const jaTem = (db: Pick<DbCompra, "compra">, userId: string, chave: Chave) =>
  "itemId" in chave ? comprouItem(db, userId, chave.itemId)
    : "cursoEstudoId" in chave ? comprouCursoEstudo(db, userId, chave.cursoEstudoId)
    : comprou(db, userId, chave.cursoAutorId);

/**
 * as instruções da compra. Pelo PROGRAMA (a compra nasceu com ele): UMA chamada — comprar_curso (90/10) ou comprar_item
 * (100% tesouro). Pelo caminho antigo, na ordem: autor, Zaeon, memo (o item não tem autor: a parte zero não vai).
 */
export const instrucoesDaCompra = (c: Pick<LinhaCompra, "id" | "pagador" | "autorEndereco" | "tesouro" | "lamportsAutor" | "lamportsZaeon" | "programa" | "itemId">): Instrucao[] => {
  if (c.programa) {
    const total = BigInt(c.lamportsAutor) + BigInt(c.lamportsZaeon);
    return [c.itemId
      ? instrucaoComprarItem({ programa: c.programa, comprador: c.pagador, tesouro: c.tesouro, compraId: c.id, total })
      : instrucaoComprarCurso({ programa: c.programa, comprador: c.pagador, autor: c.autorEndereco, tesouro: c.tesouro, compraId: c.id, total })];
  }
  return instrucoesDoSistema(c);
};
const instrucoesDoSistema = (c: Pick<LinhaCompra, "id" | "autorEndereco" | "tesouro" | "lamportsAutor" | "lamportsZaeon">): Instrucao[] => [
  ...(BigInt(c.lamportsAutor) > 0n ? [{ transferir: { para: c.autorEndereco, lamports: BigInt(c.lamportsAutor) } }] : []),
  { transferir: { para: c.tesouro, lamports: BigInt(c.lamportsZaeon) } },
  { memo: memoDaCompra(c.id) },
];

export type Checkout = { ok: true; compraId: string; usd: number; sol: number; lamports: string; expiraEm: string; mensagem?: string };
export type ErroCheckout = "nao_existe" | "ja_comprado" | "proprio" | "sem_cotacao" | "endereco_invalido" | "tesouro_diferente";

export async function abrirCheckout(
  db: DbCompra,
  e: { userId: string; /** curso de autor */ slug?: string; /** ou item do catálogo */ itemId?: string; /** ou o curso do estudo */ estudoSlug?: string; carteira: "zaeon" | "externa"; enderecoExterno?: string; agora?: Date },
  deps: {
    cotar: () => Promise<{ solUsd: number } | null>; carteiraDe: (userId: string) => Promise<{ endereco: string }>;
    /** só o endereço do autor (sem abastecer a carteira dele) */
    enderecoDe: (userId: string) => Promise<string>; tesouro: string; blockhash: () => Promise<string>;
    buscar: (assinatura: string) => Promise<TxParseada | null>;
    /** o item PAGO do catálogo pelo id (o preço é do servidor); grátis/inexistente → null */
    itemPago?: (id: string) => Promise<{ id: string; titulo: string; precoUsd: number } | null>;
    /** o programa zaeon_mercado publicado (MERCADO_PROGRAMA_ID); vazio → o caminho antigo */
    programa?: string | null;
  },
): Promise<Checkout | { ok: false; code: ErroCheckout }> {
  const agora = e.agora ?? new Date();
  let produto: { chave: Chave; precoUsd: number; autorId: string | null };
  if (e.itemId) {
    const it = deps.itemPago ? await deps.itemPago(e.itemId) : null;
    if (!it) return { ok: false, code: "nao_existe" };
    produto = { chave: { itemId: it.id }, precoUsd: it.precoUsd, autorId: null };
  } else if (e.estudoSlug) {
    const ce = await db.cursoEstudo.findUnique({ where: { slug: e.estudoSlug } });
    if (!ce || ce.status !== "publicado") return { ok: false, code: "nao_existe" };
    if (ce.autorId === e.userId) return { ok: false, code: "proprio" };
    produto = { chave: { cursoEstudoId: ce.id }, precoUsd: ce.precoUsd, autorId: ce.autorId };
  } else {
    const curso = e.slug ? await db.cursoAutor.findUnique({ where: { slug: e.slug } }) : null;
    if (!curso || curso.status !== "publicado") return { ok: false, code: "nao_existe" };
    if (curso.autorId === e.userId) return { ok: false, code: "proprio" };
    produto = { chave: { cursoAutorId: curso.id }, precoUsd: curso.precoUsd, autorId: curso.autorId };
  }
  const programa = deps.programa ?? null;
  // o tesouro é FIXO no programa: com outro no env, a compra falharia na rede — recusa antes de montar
  if (programa && deps.tesouro !== TESOURO_DO_PROGRAMA) return { ok: false, code: "tesouro_diferente" };
  if (await jaTem(db, e.userId, produto.chave)) return { ok: false, code: "ja_comprado" };
  // um pagamento que já saiu e não foi confirmado (a aba fechou, a devnet demorou): confere ANTES de cobrar de novo
  const enviada = await db.compra.findFirst({ where: { userId: e.userId, ...produto.chave, status: "pendente", assinatura: { not: null } } });
  if (enviada?.assinatura) {
    const r = await confirmarCompra(db, { userId: e.userId, compraId: enviada.id, assinatura: enviada.assinatura, agora }, { buscar: deps.buscar }).catch(() => null);
    if (r?.ok) return { ok: false, code: "ja_comprado" };
  }
  if (e.carteira === "externa" && !enderecoValido(e.enderecoExterno)) return { ok: false, code: "endereco_invalido" };
  const pagador = e.carteira === "externa" ? e.enderecoExterno! : (await deps.carteiraDe(e.userId)).endereco;

  let c = await db.compra.findFirst({ where: { userId: e.userId, ...produto.chave, status: "pendente", carteira: e.carteira, pagador, expiraEm: { gt: agora } } });
  if (c && (c.programa ?? null) !== programa) c = null;   // o caminho é congelado na compra: mudou o programa → checkout novo
  if (!c) {
    const cot = await deps.cotar();
    if (!cot || !(cot.solUsd > 0)) return { ok: false, code: "sem_cotacao" };
    const total = usdEmLamports(produto.precoUsd, cot.solUsd);
    // curso de autor: 90/10; item do catálogo: tudo pro tesouro (não tem autor)
    const { autor, zaeon } = produto.autorId ? dividir(total) : { autor: 0n, zaeon: total };
    const autorEndereco = produto.autorId ? await deps.enderecoDe(produto.autorId) : deps.tesouro;
    c = await db.compra.create({
      data: {
        userId: e.userId, ...produto.chave, status: "pendente", carteira: e.carteira, pagador, autorEndereco, tesouro: deps.tesouro, ...(programa ? { programa } : {}),
        lamportsTotal: total, lamportsAutor: autor, lamportsZaeon: zaeon, solUsd: cot.solUsd, precoUsd: produto.precoUsd,
        expiraEm: new Date(agora.getTime() + PRAZO_CHECKOUT_MS),
      },
    });
  }
  const total = BigInt(c.lamportsAutor) + BigInt(c.lamportsZaeon);
  const mensagem = e.carteira === "externa" ? base58(montarMensagem(pagador, await deps.blockhash(), instrucoesDaCompra(c))) : undefined;
  return {
    ok: true, compraId: c.id, usd: produto.precoUsd, sol: Number(total) / LAMPORTS, lamports: String(total), expiraEm: new Date(c.expiraEm).toISOString(),
    ...(mensagem ? { mensagem } : {}),
  };
}

/** a rede recusou por falta de SOL — direto (System) ou dentro do programa (o System na CPI devolve o erro 0x1) */
const SEM_SALDO = /insufficient|no record of a prior credit|debit an account|custom program error: 0x1\b/i;

export async function pagarComZaeon(
  db: DbCompra,
  e: { userId: string; compraId: string; agora?: Date },
  deps: {
    semente: (userId: string) => Promise<Uint8Array>;
    preparar: (semente: Uint8Array, ins: readonly Instrucao[]) => Promise<Preparada>;
    buscar: (assinatura: string) => Promise<TxParseada | null>;
  },
): Promise<{ ok: true; assinatura: string } | { ok: false; code: "nao_existe" | "nao_e_zaeon" | "saldo" | "rede" | "ja_comprado" | "expirado" }> {
  const agora = e.agora ?? new Date();
  const c = await db.compra.findFirst({ where: { id: e.compraId, userId: e.userId } });
  if (!c) return { ok: false, code: "nao_existe" };
  if (c.carteira !== "zaeon") return { ok: false, code: "nao_e_zaeon" };
  if (c.status === "confirmada" && c.assinatura) return { ok: true, assinatura: c.assinatura };
  if (await jaTem(db, e.userId, chaveDe(c))) return { ok: false, code: "ja_comprado" };
  if (c.assinatura) {
    // já saiu uma: ela entrou, ou ainda pode entrar → a MESMA; sumiu de vez (blockhash vencido) → libera um envio novo
    const tx = await deps.buscar(c.assinatura).catch(() => null);
    const recente = !!c.pagaEm && agora.getTime() - new Date(c.pagaEm).getTime() < ESPERA_TX_MS;
    if (tx || recente) return { ok: true, assinatura: c.assinatura };
    await db.compra.updateMany({ where: { id: c.id, status: "pendente", assinatura: c.assinatura }, data: { assinatura: null, pagaEm: null } });
  }
  if (agora.getTime() > new Date(c.expiraEm).getTime()) {
    await db.compra.updateMany({ where: { id: c.id, status: "pendente", assinatura: null }, data: { status: "expirada" } });
    return { ok: false, code: "expirado" };
  }
  const prep = await deps.preparar(await deps.semente(e.userId), instrucoesDaCompra(c));
  const pegou = await db.compra.updateMany({ where: { id: c.id, status: "pendente", assinatura: null }, data: { assinatura: prep.assinatura, pagaEm: agora } });
  if (!pegou.count) {
    const outra = await db.compra.findFirst({ where: { id: c.id } });   // outra aba enviou primeiro
    return outra?.assinatura ? { ok: true, assinatura: outra.assinatura } : { ok: false, code: "rede" };
  }
  try {
    await prep.transmitir();
    return { ok: true, assinatura: prep.assinatura };
  } catch (err) {
    if (SEM_SALDO.test(String((err as Error)?.message))) {
      // recusada na simulação: não saiu nada → libera
      await db.compra.updateMany({ where: { id: c.id, assinatura: prep.assinatura }, data: { assinatura: null, pagaEm: null } });
      return { ok: false, code: "saldo" };
    }
    return { ok: false, code: "rede" };   // pode ter entrado: a assinatura fica, o próximo clique confere
  }
}

export async function confirmarCompra(
  db: DbCompra,
  e: { userId: string; compraId: string; assinatura: string; agora?: Date },
  deps: { buscar: (assinatura: string) => Promise<TxParseada | null> },
): Promise<{ ok: true; status: "confirmada" } | { ok: false; code: VerificacaoRuim | "recibo_errado" | "nao_existe" | "assinatura_usada" | "ja_comprado" }> {
  const agora = e.agora ?? new Date();
  const c = await db.compra.findFirst({ where: { id: e.compraId, userId: e.userId } });
  if (!c) return { ok: false, code: "nao_existe" };
  if (c.status === "confirmada") return { ok: true, status: "confirmada" };
  if (await db.compra.findFirst({ where: { assinatura: e.assinatura, id: { not: c.id } } })) return { ok: false, code: "assinatura_usada" };
  const tx = await deps.buscar(e.assinatura);
  if (!tx) {
    // ainda não apareceu: GUARDA a assinatura (a Phantom só existe no navegador) pro próximo checkout conferir
    await db.compra.updateMany({ where: { id: c.id, status: "pendente", assinatura: null }, data: { assinatura: e.assinatura, pagaEm: agora } });
    return { ok: false, code: "nao_encontrada" };
  }
  const base = { pagador: c.pagador, autor: c.autorEndereco, tesouro: c.tesouro, lamportsAutor: BigInt(c.lamportsAutor), lamportsZaeon: BigInt(c.lamportsZaeon) };
  // a conferência segue o caminho em que a COMPRA nasceu (não o env de agora)
  const v = c.programa
    ? verificarPrograma(tx, { ...base, programa: c.programa, compraId: c.id, tipo: c.itemId ? "item" : "curso" })
    : verificarPagamento(tx, { ...base, memo: memoDaCompra(c.id) });
  if (v !== "ok") return { ok: false, code: v };
  if (await jaTem(db, e.userId, chaveDe(c))) return { ok: false, code: "ja_comprado" };
  const gravou = await db.compra.updateMany({ where: { id: c.id, status: { in: ["pendente", "expirada"] } }, data: { status: "confirmada", assinatura: e.assinatura, confirmadaEm: agora } });
  if (!gravou.count) {
    const agoraLinha = await db.compra.findFirst({ where: { id: c.id } });
    if (agoraLinha?.status !== "confirmada") return { ok: false, code: "nao_existe" };
  }
  return { ok: true, status: "confirmada" };
}
