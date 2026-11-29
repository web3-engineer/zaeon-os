/**
 * lib/publicacao/publicar.ts — PUBLICAR COM SELO depois do exame aprovado (P4). Banco e efeitos por parâmetro.
 *   1. a pesquisa da vitrine (uma por trabalho + conta: publicar de novo ATUALIZA) sai já "publicada", com selo, a trilha
 *      e o exame que a verificaram — sem fila de curadoria (o admin ainda pode tirar);
 *   2. o pedido por trás dela vira "publicado" (veio de um pedido, ou criamos um: todo estudo com selo tem pedido);
 *   3. AURA study_published e a credencial "study-published" na Solana — os dois idempotentes por pesquisa;
 *   4. quem PEDIU (se for outra pessoa) fica sabendo pelo Examiner.
 */
import { partesDoTrabalho, LIMITES } from "@/lib/estudos/pesquisas";
import { criarPedido, type DbPedidos, type PedidoRow } from "@/lib/pedidos/server";
import type { GrantInput } from "@/lib/aura/ledger";
import type { ExameRow } from "./responder";

type PesquisaLinha = { id: string; slug: string; resumo?: string; nicho?: string; tags?: string[]; skin?: string | null };

export type DbPublicar = DbPedidos & {
  researchWork: { findFirst(a: { where: { id: string; userId: string } }): Promise<{ title: string | null; content: string | null; workType?: string | null } | null> };
  pesquisaVitrine: {
    findFirst(a: { where: { workId: string; contaId: string } }): Promise<PesquisaLinha | null>;
    create(a: { data: Record<string, unknown> }): Promise<PesquisaLinha>;
    update(a: { where: { id: string }; data: Record<string, unknown> }): Promise<PesquisaLinha>;
  };
};

export type DepsPublicar = {
  emitir: (userId: string, input: { type: "study-published"; refId: string; title: string; metadata?: Record<string, unknown> }) => Promise<unknown>;
  grant: (db: DbPublicar, input: Omit<GrantInput, "agora">) => Promise<unknown>;
  avisarQuemPediu: (pedido: PedidoRow, slug: string) => Promise<void>;
  slugLivre: (titulo: string) => Promise<string>;
};

export async function publicarVerificado(
  db: DbPublicar,
  e: { exame: ExameRow; userId: string; nomeAutor: string; agora?: Date },
  deps: DepsPublicar,
): Promise<{ slug: string } | null> {
  const x = e.exame;
  const w = await db.researchWork.findFirst({ where: { id: x.workId, userId: e.userId } });
  if (!w) return null;
  const { partes, erro } = partesDoTrabalho({ title: w.title, content: w.content, workType: w.workType ?? null });
  if (erro || !partes) return null;
  const titulo = String(w.title ?? "").trim().slice(0, LIMITES.titulo) || "Pesquisa sem título";
  const agora = e.agora ?? new Date();

  const campos = {
    titulo, autor: e.nomeAutor, partes, status: "publicada", motivo: null, origem: "usuario",
    seloVerificado: true, cursoId: x.cursoId, exameId: x.id, verificadoEm: agora,
  };
  const ja = await db.pesquisaVitrine.findFirst({ where: { workId: x.workId, contaId: e.userId } });
  const pesquisa = ja
    ? await db.pesquisaVitrine.update({ where: { id: ja.id }, data: campos })
    : await db.pesquisaVitrine.create({ data: { ...campos, slug: await deps.slugLivre(titulo), contaId: e.userId, workId: x.workId, resumo: "", nicho: "", tags: [] } });

  // o pedido por trás do estudo: o do exame, ou um criado agora (um igual aberto vira esse mesmo)
  const porId = db.pedidoEstudo as unknown as { findUnique(a: { where: { id: string } }): Promise<PedidoRow | null> };
  let pedido: PedidoRow | null = x.pedidoId ? await porId.findUnique({ where: { id: x.pedidoId } }) : null;
  if (!pedido) {
    const r = await criarPedido(db, { userId: e.userId, entrada: { titulo }, agora });
    pedido = r.ok ? r.pedido : null;
  }
  if (pedido) await db.pedidoEstudo.update({ where: { id: pedido.id }, data: { status: "publicado", pesquisaId: pesquisa.id } });

  await deps.grant(db, { userId: e.userId, source: "study_published", refId: pesquisa.id, reason: `Estudo publicado com selo: ${titulo}` });
  await deps.emitir(e.userId, { type: "study-published", refId: pesquisa.id, title: titulo, metadata: { cursoId: x.cursoId, exameId: x.id, slug: pesquisa.slug } });
  if (pedido && pedido.autorId !== e.userId) await deps.avisarQuemPediu(pedido, pesquisa.slug).catch(() => undefined);
  return { slug: pesquisa.slug };
}
