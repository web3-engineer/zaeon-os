/**
 * FÓRUM DE ESTUDOS — o SERVIDOR (docs/superpowers/specs/2026-12-06-forum-estudos-design.md).
 * Tudo passa por `boardDoUsuario` (papel derivado, anti-IDOR) e trabalha sobre os cards do lib/estudos/board — o
 * sanitizador da cartolina genérica (cowork-store) descarta os tipos do harness, por isso os comentários têm funções
 * próprias aqui. Ler, comentar e pedir vídeo: qualquer papel. Fixar vídeo e criar cards: dono/editor.
 */
import { prisma } from "@/src/lib/prisma";
import { podeEscrever } from "@/lib/cartolina/access";
import { triggerSafe } from "@/lib/collab/realtime";
import { boardDoUsuario, canalBoard, patchBoardEstudos, type BoardEstudosView } from "@/lib/estudos/board-server";
import { LARGURA, novoIdCard, posicaoDoFilho, proximoNum, filhosDe, type CardEstudo } from "@/lib/estudos/board";
import { MAX_VIDEOS_POR_CARD, buscaDoVideo } from "@/lib/estudos/forum";
import { buscaDeVideoConfigurada, buscarVideos, type VideoAchado } from "@/lib/search/videos";

const OID = /^[a-f0-9]{24}$/i;
export const EV_COMENTARIO = "comentario";
export const MAX_COMENTARIO = 2000;
type Falha<R extends string> = { ok: false; reason: R };

// ───────────── COMENTÁRIOS ─────────────
export type ComentarioForum = { id: string; cardId: string; userId: string; nome: string; imagem: string | null; texto: string; parentId: string | null; em: string };

async function nomes(ids: string[]): Promise<Map<string, { name: string | null; image: string | null }>> {
  const us = ids.length ? await prisma.user.findMany({ where: { id: { in: [...new Set(ids)] } }, select: { id: true, name: true, image: true } }) : [];
  return new Map(us.map((u) => [u.id, { name: u.name, image: u.image }] as const));
}

/** os comentários de UM card (os 200 mais novos), em ordem de hora */
export async function comentariosDoCard(boardId: string, userId: string, cardId: string): Promise<{ ok: true; comentarios: ComentarioForum[] } | Falha<"not_found">> {
  const b = await boardDoUsuario(boardId, userId);
  if (!b) return { ok: false, reason: "not_found" };
  const rows = (await prisma.cartolinaComentario.findMany({ where: { cartolinaId: boardId, cardId }, orderBy: { createdAt: "desc" }, take: 200 })).reverse();
  const u = await nomes(rows.map((r) => r.userId));
  return {
    ok: true,
    comentarios: rows.map((r) => ({ id: r.id, cardId: r.cardId, userId: r.userId, nome: u.get(r.userId)?.name || "Colega", imagem: u.get(r.userId)?.image ?? null, texto: r.texto, parentId: r.parentId ?? null, em: r.createdAt.toISOString() })),
  };
}

/** quantos comentários cada card tem (o 💬 N do feed) — só dos cards que existem */
export async function contagemDeComentarios(boardId: string, userId: string): Promise<{ ok: true; contagem: Record<string, number> } | Falha<"not_found">> {
  const b = await boardDoUsuario(boardId, userId);
  if (!b) return { ok: false, reason: "not_found" };
  const g = await prisma.cartolinaComentario.groupBy({ by: ["cardId"], where: { cartolinaId: boardId }, _count: { _all: true } });
  const vivos = new Set(b.cards.map((c) => c.id)), contagem: Record<string, number> = {};
  for (const r of g) if (vivos.has(r.cardId)) contagem[r.cardId] = r._count._all;
  return { ok: true, contagem };
}

/** comentar/responder (qualquer papel): a resposta de uma resposta pendura na raiz (um nível) */
export async function comentarNoCard(boardId: string, userId: string, input: { cardId: unknown; texto: unknown; parentId?: unknown }): Promise<{ ok: true; id: string } | Falha<"not_found" | "invalid">> {
  const b = await boardDoUsuario(boardId, userId);
  if (!b) return { ok: false, reason: "not_found" };
  const cardId = typeof input.cardId === "string" ? input.cardId : "";
  const texto = typeof input.texto === "string" ? input.texto.trim().slice(0, MAX_COMENTARIO) : "";
  if (!texto || !b.cards.some((c) => c.id === cardId)) return { ok: false, reason: "invalid" };
  let parentId: string | null = null;
  if (input.parentId != null) {
    if (typeof input.parentId !== "string" || !OID.test(input.parentId)) return { ok: false, reason: "invalid" };
    const pai = await prisma.cartolinaComentario.findFirst({ where: { id: input.parentId, cartolinaId: boardId, cardId }, select: { id: true, parentId: true } });
    if (!pai) return { ok: false, reason: "invalid" };
    parentId = pai.parentId ?? pai.id;
  }
  const c = await prisma.cartolinaComentario.create({ data: { cartolinaId: boardId, cardId, userId, texto, parentId }, select: { id: true } });
  void triggerSafe(canalBoard(boardId), EV_COMENTARIO, { cardId });
  return { ok: true, id: c.id };
}

/** apagar: quem escreveu ou o dono do board (as respostas dele vão junto) */
export async function apagarComentario(boardId: string, userId: string, id: string): Promise<{ ok: true } | Falha<"not_found" | "forbidden">> {
  const b = await boardDoUsuario(boardId, userId);
  if (!b || !OID.test(id)) return { ok: false, reason: "not_found" };
  const c = await prisma.cartolinaComentario.findFirst({ where: { id, cartolinaId: boardId }, select: { id: true, userId: true, cardId: true } });
  if (!c) return { ok: false, reason: "not_found" };
  if (c.userId !== userId && b.papel !== "dono") return { ok: false, reason: "forbidden" };
  await prisma.cartolinaComentario.deleteMany({ where: { cartolinaId: boardId, OR: [{ id }, { parentId: id }] } });
  void triggerSafe(canalBoard(boardId), EV_COMENTARIO, { cardId: c.cardId });
  return { ok: true };
}

// ───────────── VÍDEOS (o modal que aprende) ─────────────
export type StatusVideo = "sugerido" | "recusado" | "fixado";
export type VideoView = VideoAchado & { vid: string; status: StatusVideo; motivo?: string; em: string };

const viewVideo = (r: { id: string; videoId: string; titulo: string; canal: string | null; duracao: string | null; status: string; motivo: string | null; createdAt: Date }): VideoView => ({
  vid: r.id, id: r.videoId, titulo: r.titulo, ...(r.canal ? { canal: r.canal } : {}), ...(r.duracao ? { duracao: r.duracao } : {}),
  status: (["sugerido", "recusado", "fixado"].includes(r.status) ? r.status : "sugerido") as StatusVideo, ...(r.motivo ? { motivo: r.motivo } : {}), em: r.createdAt.toISOString(),
});

/** o feed do modal: os vídeos que ESTA pessoa já recebeu neste card, o mais novo em cima */
export async function videosDoCard(boardId: string, userId: string, cardId: string): Promise<{ ok: true; videos: VideoView[] } | Falha<"not_found">> {
  const b = await boardDoUsuario(boardId, userId);
  if (!b || !b.cards.some((c) => c.id === cardId)) return { ok: false, reason: "not_found" };
  const rows = await prisma.videoSugerido.findMany({ where: { boardId, cardId, userId }, orderBy: { createdAt: "desc" }, take: MAX_VIDEOS_POR_CARD });
  return { ok: true, videos: rows.map(viewVideo) };
}

/** a busca com os motivos: a IA reescreve (curta) quando a pessoa já disse o que faltou; se falhar, a busca simples */
async function buscaComMotivos(base: string, motivos: string[], reserva: string): Promise<string> {
  if (!motivos.length) return base;
  try {
    const [{ geminiJson }, { GEMINI_MODEL_FLASH }] = await Promise.all([import("@/lib/scholar/gemini"), import("@/lib/ai/model")]);
    const r = await geminiJson<{ busca?: unknown }>(
      "Você escreve UMA busca curta (até 12 palavras) para achar um vídeo educativo no YouTube. Responda JSON {\"busca\": string}.",
      `Assunto: ${base}\nO aluno recusou os vídeos anteriores dizendo: ${motivos.map((m) => `"${m}"`).join("; ")}\nEscreva a busca que atende ao que ele pediu.`,
      { temperature: 0.2, model: GEMINI_MODEL_FLASH, timeoutMs: 8000 },
    );
    if (typeof r?.busca === "string" && r.busca.trim()) return r.busca.trim().slice(0, 240);
  } catch { /* busca simples */ }
  return reserva;
}

/** pede um vídeo (ou OUTRO, com o motivo): a sugestão anterior vira recusada; nunca repete o que a pessoa já viu ali */
export async function pedirVideo(boardId: string, userId: string, input: { cardId: unknown; motivo?: unknown }, o: { buscar?: typeof buscarVideos } = {}):
  Promise<{ ok: true; video: VideoView } | Falha<"not_found" | "invalid" | "sem_busca" | "sem_video" | "limite">> {
  const b = await boardDoUsuario(boardId, userId);
  if (!b) return { ok: false, reason: "not_found" };
  const cardId = typeof input.cardId === "string" ? input.cardId : "";
  const card = b.cards.find((c) => c.id === cardId);
  if (!card) return { ok: false, reason: "invalid" };
  if (!o.buscar && !buscaDeVideoConfigurada()) return { ok: false, reason: "sem_busca" };
  const motivo = typeof input.motivo === "string" ? input.motivo.trim().slice(0, 200) : "";
  const historico = await prisma.videoSugerido.findMany({ where: { boardId, cardId, userId }, orderBy: { createdAt: "asc" }, take: 200 });
  if (historico.length >= MAX_VIDEOS_POR_CARD) return { ok: false, reason: "limite" };
  const ultimo = [...historico].reverse().find((h) => h.status === "sugerido");
  if (ultimo && (motivo || input.motivo !== undefined)) await prisma.videoSugerido.updateMany({ where: { id: ultimo.id, userId }, data: { status: "recusado", ...(motivo ? { motivo } : {}) } });
  const motivos = [...historico.map((h) => h.motivo ?? "").filter(Boolean), ...(motivo ? [motivo] : [])];
  const pai = card.pai ? b.cards.find((c) => c.id === card.pai) : null;
  const q = await buscaComMotivos(buscaDoVideo(card, pai, []), motivos, buscaDoVideo(card, pai, motivos));
  const vistos = new Set(historico.map((h) => h.videoId));
  const achado = (await (o.buscar ?? buscarVideos)(q)).find((v) => !vistos.has(v.id));
  if (!achado) return { ok: false, reason: "sem_video" };
  const r = await prisma.videoSugerido.create({ data: { boardId, cardId, userId, videoId: achado.id, titulo: achado.titulo, canal: achado.canal ?? null, duracao: achado.duracao ?? null, status: "sugerido" } });
  return { ok: true, video: viewVideo(r) };
}

/** fixa no tema (dono/editor): vira um card de VÍDEO filho do card, pra todos */
export async function fixarVideo(boardId: string, userId: string, vid: string): Promise<{ ok: true; board: BoardEstudosView } | Falha<"not_found" | "forbidden" | "limite" | "conflict">> {
  const b = await boardDoUsuario(boardId, userId);
  if (!b || !OID.test(vid)) return { ok: false, reason: "not_found" };
  if (!podeEscrever(b.papel)) return { ok: false, reason: "forbidden" };
  const v = await prisma.videoSugerido.findFirst({ where: { id: vid, boardId, userId } });
  const pai = v ? b.cards.find((c) => c.id === v.cardId) : undefined;
  if (!v || !pai) return { ok: false, reason: "not_found" };
  const pos = posicaoDoFilho(pai, filhosDe(b.cards, pai.id), "video", () => 150);
  const card: CardEstudo = {
    id: novoIdCard("video"), tipo: "video", ...pos, w: LARGURA.video, pai: pai.id, autor: userId, em: Date.now(), num: proximoNum(b.cards, "video"),
    titulo: v.titulo, video: { id: v.videoId, titulo: v.titulo, ...(v.canal ? { canal: v.canal } : {}), ...(v.duracao ? { duracao: v.duracao } : {}) },
  };
  const r = await patchBoardEstudos(boardId, userId, { upsert: [card] });
  if (!r.ok) return { ok: false, reason: r.motivo };
  await prisma.videoSugerido.updateMany({ where: { id: vid, userId }, data: { status: "fixado" } });
  return { ok: true, board: r.board };
}

// ───────────── PERGUNTAR À IA ─────────────
/** o contexto do card pra IA: o título/texto dele e dos de cima (até 3000 caracteres) */
export function contextoDoCard(cards: readonly CardEstudo[], id: string): string {
  const porId = new Map(cards.map((c) => [c.id, c] as const)), partes: string[] = [], vistos = new Set<string>();
  let c = porId.get(id);
  while (c && !vistos.has(c.id)) {
    vistos.add(c.id);
    partes.unshift([c.titulo, c.corpo].filter(Boolean).join(": "));
    c = c.pai ? porId.get(c.pai) : undefined;
  }
  return partes.filter(Boolean).join("\n").slice(-3000);
}
