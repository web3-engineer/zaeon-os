/**
 * lib/pedidos/server.ts — criar e apoiar pedidos de estudo (P2). O banco entra por parâmetro (`DbPedidos`): a
 * ferramenta do agente e as rotas passam o Prisma; os testes, um falso.
 *   criar: o mesmo título (chave) já aberto vira APOIO (não conta no limite); senão, no máximo 5 por pessoa em 24 h.
 *   apoiar: +1 idempotente; quem pediu já conta como apoio; só pedido aberto recebe apoio.
 */
import { slugify } from "@/lib/estudos/vitrineAdmin";
import { chaveDoTitulo, cursoDoTema, normalizarPedido } from "./pedidos";
import { QUESTS, type Quest } from "./quests";

export const LIMITE_DIA = 5;
const DIA_MS = 24 * 3600_000;
export const ERRO_LIMITE = "Você já fez 5 pedidos hoje. Amanhã dá pra pedir mais.";

export type PedidoRow = {
  id: string; slug: string; chave: string; autorId: string; titulo: string; descricao: string; nicho: string; tags: string[];
  cursoId: string | null; status: string; apoiadores: string[]; criadoEm: Date;
};

/** O pedaço do Prisma que isto usa. */
export type DbPedidos = {
  pedidoEstudo: {
    findFirst(a: { where: Record<string, unknown> }): Promise<PedidoRow | null>;
    findUnique(a: { where: { slug: string } }): Promise<PedidoRow | null>;
    count(a: { where: Record<string, unknown> }): Promise<number>;
    create(a: { data: Record<string, unknown> }): Promise<PedidoRow>;
    update(a: { where: { id: string }; data: Record<string, unknown> }): Promise<PedidoRow>;
  };
};

export type ResultadoCriar =
  | { ok: true; pedido: PedidoRow; resultado: "criado" | "juntou" | "ja_era_seu" }
  | { ok: false; erro: string; code: "invalido" | "limite" };

async function slugLivre(db: DbPedidos, titulo: string): Promise<string> {
  const base = slugify(titulo);
  if (!(await db.pedidoEstudo.findUnique({ where: { slug: base } }))) return base;
  return `${base.slice(0, 54)}-${Math.random().toString(36).slice(2, 7).padEnd(5, "0")}`;
}

export async function criarPedido(db: DbPedidos, e: {
  userId: string; canalId?: string | null; entrada: unknown; quests?: readonly Quest[]; agora?: Date;
}): Promise<ResultadoCriar> {
  const n = normalizarPedido(e.entrada);
  if (!n.ok) return { ok: false, code: "invalido", erro: n.erro };
  const { titulo, descricao, nicho, tags } = n.pedido;
  const chave = chaveDoTitulo(titulo);
  const agora = e.agora ?? new Date();

  const aberto = await db.pedidoEstudo.findFirst({ where: { chave, status: "aberto" } });
  if (aberto) {
    if (aberto.autorId === e.userId || aberto.apoiadores.includes(e.userId)) return { ok: true, pedido: aberto, resultado: "ja_era_seu" };
    const pedido = await db.pedidoEstudo.update({ where: { id: aberto.id }, data: { apoiadores: { push: e.userId } } });
    return { ok: true, pedido, resultado: "juntou" };
  }

  const hoje = await db.pedidoEstudo.count({ where: { autorId: e.userId, criadoEm: { gte: new Date(agora.getTime() - DIA_MS) } } });
  if (hoje >= LIMITE_DIA) return { ok: false, code: "limite", erro: ERRO_LIMITE };

  const pedido = await db.pedidoEstudo.create({
    data: {
      slug: await slugLivre(db, titulo), chave, autorId: e.userId, titulo, descricao, nicho, tags,
      cursoId: cursoDoTema(`${titulo} ${tags.join(" ")}`, e.quests ?? QUESTS),
      origem: e.canalId ? "chat" : "vitrine", ...(e.canalId ? { canalId: e.canalId } : {}), criadoEm: agora,
    },
  });
  return { ok: true, pedido, resultado: "criado" };
}

export async function apoiar(db: DbPedidos, slug: string, userId: string):
  Promise<{ ok: true; apoios: number; apoiando: boolean } | { ok: false; code: "nao_existe" | "fechado" }> {
  const p = await db.pedidoEstudo.findUnique({ where: { slug } });
  if (!p) return { ok: false, code: "nao_existe" };
  if (p.status !== "aberto") return { ok: false, code: "fechado" };
  if (p.autorId === userId || p.apoiadores.includes(userId)) return { ok: true, apoios: p.apoiadores.length + 1, apoiando: true };
  const depois = await db.pedidoEstudo.update({ where: { id: p.id }, data: { apoiadores: { push: userId } } });
  return { ok: true, apoios: depois.apoiadores.length + 1, apoiando: true };
}
