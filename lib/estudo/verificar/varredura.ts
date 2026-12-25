/**
 * lib/estudo/verificar/varredura — o RELÓGIO de reserva (a cada 15 min, app/api/estudo/verificar). O disparo normal é na
 * hora em que a lição é gerada; o relógio só recolhe: o que falhou ou ficou parcial e já pode tentar de novo, o que ficou
 * pendente (o processo caiu, o teto do dia acabou), e os estudos ANTIGOS, aos poucos, dos mais novos para os mais velhos.
 * Barato: só lê e põe na fila; quem gasta modelo é o job.
 */
import { MAX_TENTATIVAS } from "./flag";
import type { VerificacaoRow, VerificarDb } from "./motor";

export type VarreduraDb = Pick<VerificarDb, "estudoVerificacao"> & {
  estudoArquivo: { findMany(a: { where: Record<string, unknown>; orderBy: Record<string, "asc" | "desc">; take: number; skip?: number; select: Record<string, boolean> }): Promise<{ estudoId: string; noId: string; chave: string }[]> };
};
export const POR_VOLTA = 6, ANTIGOS_POR_VOLTA = 3;
const PAGINA = 200, PAGINAS = 5, PARADA_MS = 30 * 60_000;

/** PURO: esta lição pode ir para a fila agora? */
export function podeTentar(r: VerificacaoRow, agora: number): boolean {
  if (r.tentativas >= MAX_TENTATIVAS && r.estado !== "pendente") return false;
  if (r.proximaEm && r.proximaEm.getTime() > agora) return false;
  if (r.estado === "pendente" || r.estado === "parcial" || r.estado === "falhou") return true;
  return r.estado === "rodando" && agora - r.updatedAt.getTime() > PARADA_MS; // o processo caiu no meio
}

export async function varrer(deps: { db: VarreduraDb; enfileirar(j: { estudoId: string; noId: string }): Promise<unknown>; agora?: () => number }): Promise<{ retomadas: number; antigas: number }> {
  const { db } = deps, agora = (deps.agora ?? Date.now)();
  const abertas = await db.estudoVerificacao.findMany({ where: { estado: { in: ["pendente", "parcial", "falhou", "rodando"] } }, orderBy: { updatedAt: "asc" }, take: 300 });
  const retomar = abertas.filter((r) => podeTentar(r, agora)).slice(0, POR_VOLTA);
  for (const r of retomar) await deps.enfileirar({ estudoId: r.estudoId, noId: r.noId });
  // os antigos: lições geradas pela IA que nunca passaram pela mesa
  let antigas = 0;
  for (let p = 0; p < PAGINAS && antigas < ANTIGOS_POR_VOLTA && retomar.length + antigas < POR_VOLTA; p++) {
    const textos = (await db.estudoArquivo.findMany({ where: { origem: "ia", chave: { endsWith: ":texto" } }, orderBy: { createdAt: "desc" }, take: PAGINA, skip: p * PAGINA, select: { estudoId: true, noId: true, chave: true } }))
      .filter((a) => a.chave === `ia:${a.noId}:texto`);
    if (!textos.length) break;
    const ja = new Set((await db.estudoVerificacao.findMany({ where: { estudoId: { in: [...new Set(textos.map((t) => t.estudoId))] } } })).map((r) => `${r.estudoId}:${r.noId}`));
    for (const t of textos) {
      if (ja.has(`${t.estudoId}:${t.noId}`) || antigas >= ANTIGOS_POR_VOLTA || retomar.length + antigas >= POR_VOLTA) continue;
      ja.add(`${t.estudoId}:${t.noId}`);
      await deps.enfileirar({ estudoId: t.estudoId, noId: t.noId });
      antigas++;
    }
  }
  return { retomadas: retomar.length, antigas };
}
