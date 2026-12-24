/**
 * GET /api/canal/[id]/buscar?q= — #998 (item 2): onde o termo aparece na conversa TODA (sem acento, sem maiúscula), da
 * mais antiga para a mais nova. Só os ids: a tela traz as mensagens quando a pessoa vai até uma (…/antigas?ate=).
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { prisma } from "@/lib/canal/server";
import { jsonSemCache } from "@/lib/mensagens/acoesServidor";
import { casaBusca } from "@/lib/mensagens/busca";
import { MAIS_NOVA_PRIMEIRO, MAX_ACHADOS, MAX_BUSCA, MAX_TERMO } from "@/lib/mensagens/historico";
import { quemLe } from "@/lib/mensagens/historicoServidor";

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const q = await quemLe(params.id);
  if (q instanceof Response) return q;
  const termo = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, MAX_TERMO);
  if (!termo) return jsonSemCache({ ids: [] });
  const linhas = await prisma.canalMensagem.findMany({
    where: { canalId: q.canal.id, ...(q.desde ? { createdAt: { gt: q.desde } } : {}) },
    orderBy: MAIS_NOVA_PRIMEIRO, take: MAX_BUSCA,
    select: { id: true, texto: true, autorTipo: true, apagadaEm: true, apagadaPara: true },
  });
  const ids = linhas
    .filter((m) => m.autorTipo !== "sistema" && !m.apagadaEm && !(m.apagadaPara ?? []).includes(q.u.id) && casaBusca(m.texto, termo))
    .slice(0, MAX_ACHADOS).map((m) => m.id).reverse();
  return jsonSemCache({ ids });
}
