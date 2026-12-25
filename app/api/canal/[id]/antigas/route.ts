/**
 * GET /api/canal/[id]/antigas?antes=<cursor>[&ate=<mensagem>] — #998 (item 2): as mensagens mais antigas que o cursor,
 * da mais velha para a mais nova. Com `ate`, vem tudo até aquela mensagem (a busca, a resposta citada, o "Ir até ela").
 * `antigas` na resposta é o próximo cursor; null = chegou ao começo da conversa. Só quem lê a conversa.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { prisma, isObjectId, agentesDoCanal, pessoas, paraWire, comRespostas } from "@/lib/canal/server";
import { semFotoEmbutida } from "@/lib/canal/aviso";
import { comSalva } from "@/lib/mensagens/extras";
import { jsonSemCache } from "@/lib/mensagens/acoesServidor";
import { antesDo, cursorDe, FOLGA_ATE, lerCursor, MAIS_NOVA_PRIMEIRO, MAX_ATE, PAGINA } from "@/lib/mensagens/historico";
import { quemLe } from "@/lib/mensagens/historicoServidor";

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const q = await quemLe(params.id);
  if (q instanceof Response) return q;
  const { u, canal, desde } = q;
  const busca = new URL(req.url).searchParams;
  const cursor = lerCursor(busca.get("antes"));
  if (!cursor) return jsonSemCache({ error: "Diga a partir de onde (antes)." }, 400);
  const where = { canalId: canal.id, AND: [antesDo(cursor), ...(desde ? [{ createdAt: { gt: desde } }] : [])] };

  let take = PAGINA;
  const ate = busca.get("ate");
  if (ate) {
    const alvo = isObjectId(ate) ? await prisma.canalMensagem.findFirst({ where: { id: ate, canalId: canal.id } }) : null;
    if (!alvo || (alvo.apagadaPara ?? []).includes(u.id) || (desde && alvo.createdAt <= desde)) return jsonSemCache({ error: "Not found" }, 404);
    const noMeio = await prisma.canalMensagem.count({ where: { ...where, AND: [...where.AND, { createdAt: { gte: alvo.createdAt } }] } });
    take = Math.min(MAX_ATE, Math.max(PAGINA, noMeio + FOLGA_ATE));
  }
  const [desc, agentes] = await Promise.all([
    prisma.canalMensagem.findMany({ where, orderBy: MAIS_NOVA_PRIMEIRO, take }),
    agentesDoCanal(u.id, canal.agentes),
  ]);
  const msgs = [...desc].reverse().filter((m) => !(m.apagadaPara ?? []).includes(u.id));
  const gente = await pessoas(msgs.filter((m) => m.autorTipo !== "agente").map((m) => m.autorId));
  const wires = await comRespostas(msgs, msgs.map((m) => paraWire(m, gente, agentes)), gente, agentes);
  return jsonSemCache({
    mensagens: comSalva(msgs, wires.map(semFotoEmbutida), u.id),
    antigas: desc.length === take ? cursorDe(desc[desc.length - 1]!) : null,
  });
}
