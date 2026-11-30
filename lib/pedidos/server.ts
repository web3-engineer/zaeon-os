/**
 * lib/pedidos/server.ts — criar e apoiar pedidos de estudo (P2). O banco entra por parâmetro (`DbPedidos`): a
 * ferramenta do agente e as rotas passam o Prisma; os testes, um falso.
 *   criar: o mesmo título (chave) já aberto vira APOIO (não conta no limite); senão, no máximo 5 por pessoa em 24 h.
 *   apoiar: +1 idempotente; quem pediu já conta como apoio; só pedido aberto recebe apoio. O +1 é uma escrita
 *   CONDICIONAL (só se ainda não apoia): duas abas ao mesmo tempo não contam a mesma pessoa duas vezes.
 */
import { slugify } from "@/lib/estudos/vitrineAdmin";
import { chaveDoTitulo, cursoDoTema, normalizarPedido } from "./pedidos";
import { questsAtivas, type Quest } from "./quests";

export const LIMITE_DIA = 5;

/** +1 só se o pedido ainda está aberto E a pessoa ainda não está lá (no banco, não na leitura de antes). */
const entrarComoApoio = (db: DbPedidos, id: string, userId: string) =>
  db.pedidoEstudo.updateMany({ where: { id, status: "aberto", NOT: { apoiadores: { has: userId } } }, data: { apoiadores: { push: userId } } });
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
    updateMany(a: { where: Record<string, unknown>; data: Record<string, unknown> }): Promise<{ count: number }>;
  };
};

export type ResultadoCriar =
  | { ok: true; pedido: PedidoRow; resultado: "criado" | "juntou" | "ja_era_seu" }
  | { ok: false; erro: string; code: "invalido" | "limite" };

const comSufixo = (base: string) => `${base.slice(0, 54)}-${Math.random().toString(36).slice(2, 7).padEnd(5, "0")}`;

async function slugLivre(db: DbPedidos, titulo: string): Promise<string> {
  const base = slugify(titulo);
  if (!(await db.pedidoEstudo.findUnique({ where: { slug: base } }))) return base;
  return comSufixo(base);
}

/** slug único: se outra criação gravou o mesmo slug no meio-tempo (P2002), tenta de novo com sufixo (até 3 vezes). */
async function criarComSlug(db: DbPedidos, titulo: string, data: Record<string, unknown>): Promise<PedidoRow> {
  let slug = await slugLivre(db, titulo);
  for (let tentativa = 0; ; tentativa++) {
    try {
      return await db.pedidoEstudo.create({ data: { ...data, slug } });
    } catch (e) {
      if ((e as { code?: string })?.code !== "P2002" || tentativa >= 2) throw e;
      slug = comSufixo(slugify(titulo));
    }
  }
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
    await entrarComoApoio(db, aberto.id, e.userId);
    const depois = await db.pedidoEstudo.findUnique({ where: { slug: aberto.slug } });
    // gravou (ou outra aba gravou o mesmo apoio) → juntou; se o pedido FECHOU no meio-tempo, segue e cria um novo
    if (depois && depois.status === "aberto" && depois.apoiadores.includes(e.userId)) return { ok: true, pedido: depois, resultado: "juntou" };
  }

  const hoje = await db.pedidoEstudo.count({ where: { autorId: e.userId, criadoEm: { gte: new Date(agora.getTime() - DIA_MS) } } });
  if (hoje >= LIMITE_DIA) return { ok: false, code: "limite", erro: ERRO_LIMITE };

  const pedido = await criarComSlug(db, titulo, {
      chave, autorId: e.userId, titulo, descricao, nicho, tags,
      cursoId: cursoDoTema(`${titulo} ${tags.join(" ")}`, e.quests ?? questsAtivas()),
      origem: e.canalId ? "chat" : "vitrine", ...(e.canalId ? { canalId: e.canalId } : {}), criadoEm: agora,
  });
  return { ok: true, pedido, resultado: "criado" };
}

export async function apoiar(db: DbPedidos, slug: string, userId: string):
  Promise<{ ok: true; apoios: number; apoiando: boolean } | { ok: false; code: "nao_existe" | "fechado" }> {
  const p = await db.pedidoEstudo.findUnique({ where: { slug } });
  if (!p) return { ok: false, code: "nao_existe" };
  if (p.status !== "aberto") return { ok: false, code: "fechado" };
  if (p.autorId === userId || p.apoiadores.includes(userId)) return { ok: true, apoios: p.apoiadores.length + 1, apoiando: true };
  await entrarComoApoio(db, p.id, userId);
  const depois = await db.pedidoEstudo.findUnique({ where: { slug } });
  // a escrita condicional não pegou e o pedido fechou no meio-tempo → não diz "apoiando" sem ter gravado
  if (!depois || depois.status !== "aberto" || !depois.apoiadores.includes(userId)) return { ok: false, code: "fechado" };
  return { ok: true, apoios: new Set(depois.apoiadores).size + 1, apoiando: true };
}

// ─────────────────────────── P4 · assumir um pedido ───────────────────────────

export const PRAZO_ASSUMIDO_MS = 14 * 86_400_000;

/**
 * Assumir: só pedido ABERTO, com trilha, por quem concluiu essa trilha (`elegivelPara`). A escrita é condicional
 * (status ainda "aberto"): dois ao mesmo tempo, só um ganha. Fica com a pessoa por 14 dias.
 */
export async function assumir(
  db: DbPedidos, slug: string, userId: string, elegivelPara: (cursoId: string) => Promise<boolean>, agora = new Date(),
): Promise<{ ok: true; assumidoAte: Date } | { ok: false; code: "nao_existe" | "fechado" | "sem_trilha" | "nao_elegivel" | "ja_assumido" }> {
  const p = await db.pedidoEstudo.findUnique({ where: { slug } });
  if (!p) return { ok: false, code: "nao_existe" };
  if (p.status === "assumido") return { ok: false, code: "ja_assumido" };
  if (p.status !== "aberto") return { ok: false, code: "fechado" };
  if (!p.cursoId) return { ok: false, code: "sem_trilha" };
  if (!(await elegivelPara(p.cursoId))) return { ok: false, code: "nao_elegivel" };
  const assumidoAte = new Date(agora.getTime() + PRAZO_ASSUMIDO_MS);
  const r = await db.pedidoEstudo.updateMany({ where: { id: p.id, status: "aberto" }, data: { status: "assumido", responsavelId: userId, assumidoAte } });
  return r.count ? { ok: true, assumidoAte } : { ok: false, code: "ja_assumido" };
}

/** prazo de quem assumiu venceu sem publicar → o pedido volta a aberto (chamado antes de listar) */
export async function soltarVencidos(db: DbPedidos, agora = new Date()): Promise<void> {
  await db.pedidoEstudo.updateMany({ where: { status: "assumido", assumidoAte: { lt: agora } }, data: { status: "aberto", responsavelId: null, assumidoAte: null } });
}
