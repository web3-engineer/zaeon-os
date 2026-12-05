import { prisma } from "@/src/lib/prisma";
import { isPapelConvidavel } from "@/lib/cartolina/access";

const oid = (s: string) => /^[a-f0-9]{24}$/i.test(s);
type Resultado = { ok: true } | { ok: false; reason: "not_found" | "forbidden" | "invalid" | "conflict" };

/** Convite nominal: fica pendente até o destinatário aceitar; não dá acesso antes. */
export async function criarConviteEstudo(estudoId: string, deId: string, paraId: string, papel: string): Promise<Resultado> {
  if (!oid(estudoId) || !oid(paraId) || !oid(deId) || paraId === deId || !isPapelConvidavel(papel)) return { ok: false, reason: "invalid" };
  const estudo = await prisma.estudo.findUnique({ where: { id: estudoId }, select: { id: true, ownerId: true } });
  if (!estudo) return { ok: false, reason: "not_found" };
  if (estudo.ownerId !== deId) return { ok: false, reason: "forbidden" };
  const [user, membro] = await Promise.all([
    prisma.user.findUnique({ where: { id: paraId }, select: { id: true } }),
    prisma.estudoMembro.findUnique({ where: { estudoId_userId: { estudoId, userId: paraId } } }),
  ]);
  if (!user) return { ok: false, reason: "not_found" };
  if (membro) return { ok: false, reason: "conflict" };
  await prisma.conviteEstudo.upsert({
    where: { estudoId_paraId: { estudoId, paraId } },
    create: { estudoId, deId, paraId, papel },
    update: { deId, papel, status: "pendente" },
  });
  return { ok: true };
}

/** Resolve o convite e cria o membro atomicamente, sem rebaixar quem já é membro. */
export async function responderConviteEstudo(conviteId: string, userId: string, aceitar: boolean): Promise<Resultado> {
  if (!oid(conviteId)) return { ok: false, reason: "invalid" };
  return prisma.$transaction(async (tx) => {
    const convite = await tx.conviteEstudo.findUnique({ where: { id: conviteId } });
    if (!convite || convite.paraId !== userId) return { ok: false, reason: "not_found" } as const;
    if (convite.status !== "pendente") return { ok: false, reason: "conflict" } as const;
    const atualizado = await tx.conviteEstudo.updateMany({ where: { id: conviteId, paraId: userId, status: "pendente" }, data: { status: aceitar ? "aceito" : "recusado" } });
    if (!atualizado.count) return { ok: false, reason: "conflict" } as const;
    if (aceitar) {
      const estudo = await tx.estudo.findUnique({ where: { id: convite.estudoId }, select: { ownerId: true } });
      if (!estudo || estudo.ownerId !== convite.deId) throw new Error("Estudo indisponível");
      await tx.estudoMembro.upsert({
        where: { estudoId_userId: { estudoId: convite.estudoId, userId } },
        create: { estudoId: convite.estudoId, userId, papel: convite.papel },
        update: {},
      });
    }
    return { ok: true } as const;
  });
}

/** Só o dono remove; o dono nunca sai. */
export async function removerMembro(estudoId: string, donoId: string, userId: string): Promise<Resultado> {
  if (!oid(estudoId) || !oid(userId)) return { ok: false, reason: "invalid" };
  const estudo = await prisma.estudo.findUnique({ where: { id: estudoId }, select: { ownerId: true } });
  if (!estudo) return { ok: false, reason: "not_found" };
  if (estudo.ownerId !== donoId) return { ok: false, reason: "forbidden" };
  if (userId === estudo.ownerId) return { ok: false, reason: "invalid" };
  await prisma.estudoMembro.deleteMany({ where: { estudoId, userId } });
  return { ok: true };
}

/** `em` (#917): quando o convite chegou — a hora do REENVIO, se houve (a mesma regra do Perfil: `dataDoConvite`). */
export type ConviteDoUsuario = { id: string; estudoId: string; papel: string; titulo: string; deNome: string; em: string | null };

/** pendente = a última vez que foi mandado (o convite é reaproveitado no reenvio); igual a dataDoConvite (notificações) */
const quandoChegou = (c: { updatedAt?: Date | null; createdAt?: Date | null }): string | null => {
  const d = c.updatedAt ?? c.createdAt;
  return d instanceof Date && Number.isFinite(+d) ? d.toISOString() : null;
};

/** Convites pendentes do usuário, com título do estudo e nome de quem convidou (2 consultas em lote). */
export async function conviteDoUsuario(userId: string): Promise<ConviteDoUsuario[]> {
  if (!oid(userId)) return [];
  const convites = await prisma.conviteEstudo.findMany({ where: { paraId: userId, status: "pendente" }, orderBy: { updatedAt: "desc" } });
  if (!convites.length) return [];
  const estudoIds = [...new Set(convites.map((c) => c.estudoId))];
  const deIds = [...new Set(convites.map((c) => c.deId))];
  const [estudos, users] = await Promise.all([
    prisma.estudo.findMany({ where: { id: { in: estudoIds } }, select: { id: true, titulo: true } }),
    prisma.user.findMany({ where: { id: { in: deIds } }, select: { id: true, name: true } }),
  ]);
  const titulos = new Map(estudos.map((e) => [e.id, e.titulo]));
  const nomes = new Map(users.map((u) => [u.id, u.name ?? ""]));
  return convites.map((c) => ({ id: c.id, estudoId: c.estudoId, papel: c.papel, titulo: titulos.get(c.estudoId) ?? "", deNome: nomes.get(c.deId) ?? "", em: quandoChegou(c) }));
}
