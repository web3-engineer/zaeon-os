/**
 * lib/publicacao/selo.ts — a PROVA PÚBLICA do selo "✓ Autor verificado" (P4): o que qualquer pessoa pode conferir sobre
 * um estudo publicado com selo — a trilha e quando foi concluída, quando o exame foi aprovado e com que nota, e a
 * credencial na Solana. NUNCA as perguntas, as respostas nem os comentários do exame (ficam com o autor).
 */
import { QUESTS } from "@/lib/pedidos/quests";

export type ProvaDoSelo = {
  titulo: string; autor: string; trilha: string; trilhaConcluidaEm: string | null; exameAprovadoEm: string; nota: string;
  credencial: { status: string; explorer: string | null };
};

const nomeDaTrilha = (cursoId: string | null | undefined) => QUESTS.find((q) => q.cursoId === cursoId)?.titulo ?? "trilha concluída";

export function provaPublicaDoSelo(e: {
  pesquisa: { titulo: string; autor: string; cursoId: string | null };
  exame: { notas: number[]; updatedAt: Date };
  trilhaConcluidaEm: Date | null;
  credencial: { status: string; assetId: string | null; network: string } | null;
}): ProvaDoSelo {
  const soma = e.exame.notas.reduce((s, n) => s + n, 0);
  return {
    titulo: e.pesquisa.titulo,
    autor: e.pesquisa.autor,
    trilha: nomeDaTrilha(e.pesquisa.cursoId),
    trilhaConcluidaEm: e.trilhaConcluidaEm ? e.trilhaConcluidaEm.toISOString() : null,
    exameAprovadoEm: new Date(e.exame.updatedAt).toISOString(),
    nota: `${soma}/${e.exame.notas.length * 2}`,
    credencial: e.credencial
      ? { status: e.credencial.status, explorer: e.credencial.assetId ? `https://explorer.solana.com/address/${e.credencial.assetId}?cluster=${e.credencial.network === "mainnet" ? "mainnet-beta" : e.credencial.network}` : null }
      : { status: "nenhuma", explorer: null },
  };
}

/** quando a trilha ficou completa: o momento em que o ÚLTIMO módulo foi aprovado pela primeira vez */
export function concluidaEm(aprovacoes: { noId: string; createdAt: Date }[], nos: string[]): Date | null {
  const primeira = new Map<string, number>();
  for (const a of aprovacoes) {
    const t = new Date(a.createdAt).getTime();
    if (!primeira.has(a.noId) || t < primeira.get(a.noId)!) primeira.set(a.noId, t);
  }
  if (!nos.length || nos.some((n) => !primeira.has(n))) return null;
  return new Date(Math.max(...nos.map((n) => primeira.get(n)!)));
}

type DbSelo = {
  pesquisaVitrine: { findUnique(a: { where: { slug: string } }): Promise<{ id: string; titulo: string; autor: string; status: string; seloVerificado: boolean; cursoId: string | null; exameId: string | null; contaId: string | null } | null> };
  exameAutor: { findUnique(a: { where: { id: string } }): Promise<{ notas: number[]; updatedAt: Date } | null> };
  questProva: { findMany(a: { where: Record<string, unknown>; select?: Record<string, boolean> }): Promise<{ noId: string; createdAt: Date }[]> };
  credential: { findFirst(a: { where: Record<string, unknown> }): Promise<{ status: string; assetId: string | null; network: string } | null> };
};

/** a prova pública de um slug — null se não existe, não está publicada ou não tem selo */
export async function carregarSelo(db: DbSelo, slug: string, nosDaTrilha: (cursoId: string) => string[]): Promise<ProvaDoSelo | null> {
  const p = await db.pesquisaVitrine.findUnique({ where: { slug } });
  if (!p || p.status !== "publicada" || !p.seloVerificado || !p.exameId) return null;
  const exame = await db.exameAutor.findUnique({ where: { id: p.exameId } });
  if (!exame) return null;
  const aprov = p.contaId && p.cursoId
    ? await db.questProva.findMany({ where: { userId: p.contaId, cursoId: p.cursoId, aprovado: true }, select: { noId: true, createdAt: true } })
    : [];
  const credencial = p.contaId
    ? await db.credential.findFirst({ where: { userId: p.contaId, type: "study-published", refId: p.id } }).catch(() => null)
    : null;
  return provaPublicaDoSelo({ pesquisa: p, exame, trilhaConcluidaEm: p.cursoId ? concluidaEm(aprov, nosDaTrilha(p.cursoId)) : null, credencial });
}
