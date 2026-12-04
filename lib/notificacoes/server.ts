/**
 * lib/notificacoes/server.ts — lê as 4 tabelas de convite da pessoa logada e devolve no formato comum
 * (lib/notificacoes/central.ts). Sem tabela nova: o "visto" e o "Limpar" são os do sino (CanalSino).
 * Cada origem falha sozinha (vira lista vazia): um erro no Escritório não apaga as amizades.
 * O Escritório só entra com a flag dele ligada, e a sala nova só com ESTUDO_ARTEFATO.
 */
import { prisma } from "@/src/lib/prisma";
import { escritorioCowork } from "@/lib/canal/flags";
import { mensagensOn } from "@/lib/mensagens/flags";
import { estudoArtefatoOn } from "@/lib/estudo/flag";
import { estadoDoSino, type EstadoSino, type PessoaSino } from "@/lib/canal/sino";
import type { ConviteBruto } from "./central";

const LIMITE = 60;
const RESPONDIDOS = { in: ["aceito", "recusado"] };
type Linha = { id: string; deId: string; paraId: string; status: string; createdAt: Date };

const nada = <T,>(): T[] => [];

/**
 * Board e sala: convidar de novo a mesma pessoa REAPROVEITA o convite (upsert por quadro/estudo + pessoa), e o
 * `createdAt` fica o do primeiro. O pendente mostra quando foi (re)enviado, o `updatedAt`; senão um convite de agora
 * aparecia como "ontem" (achado no teste do #914).
 */
export const dataDoConvite = (r: { status: string; createdAt: Date; updatedAt: Date }): Date => (r.status === "pendente" ? r.updatedAt : r.createdAt);

async function pessoas(ids: string[]): Promise<Map<string, PessoaSino>> {
  const uniq = [...new Set(ids.filter((v) => /^[a-f0-9]{24}$/i.test(v)))];
  if (!uniq.length) return new Map();
  const rows = await prisma.user.findMany({ where: { id: { in: uniq } }, select: { id: true, name: true, image: true } }).catch(nada<{ id: string; name: string | null; image: string | null }>);
  return new Map(rows.map((r) => [r.id, { id: r.id, nome: r.name || "Alguém", avatar: r.image ?? null }]));
}

/** amizade: os pedidos que chegaram (pendentes) e as respostas aos que você mandou */
async function amizades(eu: string): Promise<ConviteBruto[]> {
  const rows = await prisma.connectionRequest.findMany({
    where: { OR: [{ receiverId: eu, status: "PENDING" }, { senderId: eu, status: { in: ["ACCEPTED", "REJECTED"] } }] },
    orderBy: { createdAt: "desc" }, take: LIMITE,
    select: { id: true, senderId: true, receiverId: true, status: true, createdAt: true },
  });
  return rows.map((r) => ({
    origem: "amizade" as const, id: r.id, status: r.status, criadoEm: r.createdAt, respondidoEm: null,
    direcao: r.receiverId === eu ? "recebido" as const : "enviado" as const,
    pessoa: { id: r.receiverId === eu ? r.senderId : r.receiverId, nome: "", avatar: null },
  }));
}

/** Escritório: o mesmo que o sino de lá mostra (recebidos pendentes + respondidos nas duas direções) */
async function escritorio(eu: string): Promise<ConviteBruto[]> {
  if (!(escritorioCowork() || mensagensOn())) return [];
  const rows: (Linha & { dmCanalId: string | null; canalId: string | null; respondidoEm: Date | null })[] = await prisma.canalConvite.findMany({
    where: { OR: [{ paraId: eu, status: "pendente" }, { status: RESPONDIDOS, OR: [{ deId: eu }, { paraId: eu }] }] },
    orderBy: { createdAt: "desc" }, take: LIMITE,
  });
  const ids = [...new Set(rows.map((r) => r.canalId).filter((v): v is string => !!v))];
  const titulos = new Map<string, string>(ids.length
    ? (await prisma.canal.findMany({ where: { id: { in: ids } }, select: { id: true, titulo: true } }).catch(nada<{ id: string; titulo: string }>)).map((c) => [c.id, c.titulo])
    : []);
  return rows.map((r) => ({
    origem: "escritorio" as const, id: r.id, status: r.status, criadoEm: r.createdAt, respondidoEm: r.respondidoEm,
    direcao: r.paraId === eu ? "recebido" as const : "enviado" as const,
    pessoa: { id: r.paraId === eu ? r.deId : r.paraId, nome: "", avatar: null },
    titulo: r.canalId ? titulos.get(r.canalId) ?? "a conversa" : null,
    alvoId: r.dmCanalId,
  }));
}

/** board compartilhado: convites que chegaram (pendentes) e respostas aos que você mandou */
async function boards(eu: string): Promise<ConviteBruto[]> {
  const rows: (Linha & { cartolinaId: string; papel: string; updatedAt: Date })[] = await prisma.conviteBoard.findMany({
    where: { OR: [{ paraId: eu, status: "pendente" }, { deId: eu, status: RESPONDIDOS }] },
    orderBy: { updatedAt: "desc" }, take: LIMITE,
  });
  if (!rows.length) return [];
  const quadros = await prisma.cartolina.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.cartolinaId))] }, surface: "meus-estudos" }, select: { id: true, titulo: true, ownerId: true } });
  const porId = new Map(quadros.map((q) => [q.id, q]));
  return rows.flatMap((r) => {
    const q = porId.get(r.cartolinaId);
    // a mesma regra de /api/estudos/convites: o board ainda existe e quem convidou ainda é o dono
    if (!q || q.ownerId !== r.deId) return [];
    const recebi = r.paraId === eu;
    return [{
      origem: "board" as const, id: r.id, status: r.status, criadoEm: dataDoConvite(r), respondidoEm: r.status === "pendente" ? null : r.updatedAt,
      direcao: recebi ? "recebido" as const : "enviado" as const,
      pessoa: { id: recebi ? r.deId : r.paraId, nome: "", avatar: null },
      titulo: q.titulo, papel: r.papel, alvoId: q.id,
    }];
  });
}

/** sala de estudos nova (ConviteEstudo) */
async function salas(eu: string): Promise<ConviteBruto[]> {
  if (!estudoArtefatoOn()) return [];
  const rows: (Linha & { estudoId: string; papel: string; updatedAt: Date })[] = await prisma.conviteEstudo.findMany({
    where: { OR: [{ paraId: eu, status: "pendente" }, { deId: eu, status: RESPONDIDOS }] },
    orderBy: { updatedAt: "desc" }, take: LIMITE,
  });
  if (!rows.length) return [];
  const estudos = await prisma.estudo.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.estudoId))] } }, select: { id: true, titulo: true, ownerId: true } });
  const porId = new Map(estudos.map((e) => [e.id, e]));
  return rows.flatMap((r) => {
    const e = porId.get(r.estudoId);
    if (!e || e.ownerId !== r.deId) return [];
    const recebi = r.paraId === eu;
    return [{
      origem: "sala" as const, id: r.id, status: r.status, criadoEm: dataDoConvite(r), respondidoEm: r.status === "pendente" ? null : r.updatedAt,
      direcao: recebi ? "recebido" as const : "enviado" as const,
      pessoa: { id: recebi ? r.deId : r.paraId, nome: "", avatar: null },
      titulo: e.titulo, papel: r.papel, alvoId: e.id,
    }];
  });
}

/** Tudo da pessoa + o estado do sino. Cada origem que falhar vira lista vazia. */
export async function carregarNotificacoes(eu: string): Promise<{ brutos: ConviteBruto[]; sino: EstadoSino }> {
  const [listas, registro] = await Promise.all([
    Promise.all([amizades, escritorio, boards, salas].map((f) => f(eu).catch(nada<ConviteBruto>))),
    prisma.canalSino.findUnique({ where: { userId: eu } }).catch(() => null),
  ]);
  const brutos = listas.flat();
  const gente = await pessoas(brutos.map((b) => b.pessoa.id));
  return {
    brutos: brutos.map((b) => ({ ...b, pessoa: gente.get(b.pessoa.id) ?? { id: b.pessoa.id, nome: "Alguém", avatar: null } })),
    sino: estadoDoSino(registro),
  };
}
