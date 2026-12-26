/**
 * GET /api/canal/[id]/arquivos — #998 PR 2 (item 10): os PDFs, as fotos e os links já mandados nesta conversa, do mais
 * novo para o mais antigo, com quem mandou. Só o que ainda aparece para quem pede (não apagado, nem de antes do
 * "apagar conversa"). Olha as últimas MAX_BUSCA mensagens, como a busca.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { prisma, pessoas } from "@/lib/canal/server";
import { jsonSemCache } from "@/lib/mensagens/acoesServidor";
import { separarArquivosDaConversa } from "@/lib/mensagens/arquivos";
import { MAIS_NOVA_PRIMEIRO, MAX_BUSCA } from "@/lib/mensagens/historico";
import { quemLe } from "@/lib/mensagens/historicoServidor";

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const q = await quemLe(params.id);
  if (q instanceof Response) return q;
  const linhas = await prisma.canalMensagem.findMany({
    where: { canalId: q.canal.id, autorTipo: "humano", ...(q.desde ? { createdAt: { gt: q.desde } } : {}) },
    orderBy: MAIS_NOVA_PRIMEIRO, take: MAX_BUSCA,
    select: { id: true, texto: true, autorTipo: true, autorId: true, createdAt: true, anexos: true, apagadaEm: true, apagadaPara: true },
  });
  const visiveis = linhas.filter((m) => !m.apagadaEm && !(m.apagadaPara ?? []).includes(q.u.id));
  const comAlgo = visiveis.filter((m) => m.anexos || /https?:\/\/|www\./i.test(m.texto));
  const gente = await pessoas([...new Set(comAlgo.map((m) => m.autorId))]);
  return jsonSemCache(separarArquivosDaConversa(comAlgo, (id) => (id === q.u.id ? "Você" : gente.get(id)?.nome ?? "Alguém")));
}
