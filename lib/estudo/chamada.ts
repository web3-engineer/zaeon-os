/**
 * lib/estudo/chamada — o LINK de convite do estudo ("Chamar seus amigos pra estudar"). Quem abre o link, logado, entra no
 * estudo como LEITOR (lê e estuda com o próprio progresso; o dono promove a editor em "Compartilhar").
 * O token é o da cartolina (lib/cartolina/convite): assinado, sem tabela, vale 7 dias e morre quando o dono troca o sal
 * (Estudo.conviteSalt). O banco entra injetado (os testes usam um de mentira).
 */
import { criarConvite, lerConvite, novoSal } from "@/lib/cartolina/convite";

export const PAPEL_DA_CHAMADA = "leitor" as const;
const oid = (s: unknown): s is string => typeof s === "string" && /^[a-f0-9]{24}$/i.test(s);

type Linha = { id: string; ownerId: string; titulo: string; conviteSalt?: string | null };
/** o pedaço do Prisma que a chamada usa */
export type ChamadaDb = {
  estudo: {
    findUnique(a: { where: { id: string }; select: { id: true; ownerId: true; titulo: true; conviteSalt: true } }): Promise<Linha | null>;
    updateMany(a: { where: { id: string; ownerId: string }; data: { conviteSalt: string } }): Promise<{ count: number }>;
  };
  estudoMembro: {
    upsert(a: { where: { estudoId_userId: { estudoId: string; userId: string } }; create: { estudoId: string; userId: string; papel: string }; update: Record<string, never> }): Promise<unknown>;
  };
};
const CAMPOS = { id: true, ownerId: true, titulo: true, conviteSalt: true } as const;

export const caminhoDaChamada = (estudoId: string, token: string): string => `/chamada/${estudoId}?convite=${encodeURIComponent(token)}`;

/**
 * O link do estudo, só para o dono (estranho = "not_found": nunca revela que o estudo existe). `trocar` gera um sal novo:
 * os links já mandados param de valer.
 */
export async function linkDaChamada(db: ChamadaDb, estudoId: string, donoId: string, o: { trocar?: boolean; agora?: number } = {}): Promise<{ ok: true; caminho: string } | { ok: false; reason: "not_found" | "invalid" }> {
  if (!oid(estudoId) || !oid(donoId)) return { ok: false, reason: "invalid" };
  const e = await db.estudo.findUnique({ where: { id: estudoId }, select: CAMPOS });
  if (!e || e.ownerId !== donoId) return { ok: false, reason: "not_found" };
  let sal = e.conviteSalt;
  if (!sal || o.trocar) {
    sal = novoSal();
    const r = await db.estudo.updateMany({ where: { id: estudoId, ownerId: donoId }, data: { conviteSalt: sal } });
    if (!r.count) return { ok: false, reason: "not_found" };
  }
  return { ok: true, caminho: caminhoDaChamada(estudoId, criarConvite(estudoId, PAPEL_DA_CHAMADA, sal, o.agora)) };
}

/**
 * Entrar pelo link. Convite adulterado, vencido, de outro estudo ou com o sal trocado = "not_found" (uma resposta só:
 * não diz qual foi o problema nem se o estudo existe). Quem já está no estudo continua com o papel que tem; o dono também.
 */
export async function entrarPelaChamada(db: ChamadaDb, estudoId: string, token: unknown, userId: string, agora = Date.now()): Promise<{ ok: true; estudoId: string; titulo: string } | { ok: false; reason: "not_found" | "invalid" }> {
  if (!oid(estudoId) || !oid(userId)) return { ok: false, reason: "invalid" };
  const lido = lerConvite(token, estudoId, agora);
  if (!lido) return { ok: false, reason: "not_found" };
  const e = await db.estudo.findUnique({ where: { id: estudoId }, select: CAMPOS });
  if (!e || !e.conviteSalt || e.conviteSalt !== lido.sal) return { ok: false, reason: "not_found" };
  // o papel é sempre o da chamada (o token assinado não promove ninguém além dele); `update: {}` não rebaixa nem promove quem já é membro
  if (e.ownerId !== userId) await db.estudoMembro.upsert({ where: { estudoId_userId: { estudoId, userId } }, create: { estudoId, userId, papel: PAPEL_DA_CHAMADA }, update: {} });
  return { ok: true, estudoId, titulo: e.titulo };
}
