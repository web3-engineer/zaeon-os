/**
 * POST /api/canal/[id]/mensagem/[mid]/reacao { emoji } — #978 PR 2 (item 8): reagir a uma mensagem.
 * Uma reação por pessoa: a mesma de novo tira, outra troca (lib/mensagens/acoes). Vai ao vivo (mensagem-mudou).
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { prisma } from "@/lib/canal/server";
import { alternarReacao, ehReacao, lerReacoes } from "@/lib/mensagens/acoes";
import { acharMensagem, jsonSemCache, publicarMudanca } from "@/lib/mensagens/acoesServidor";

export async function POST(req: Request, { params }: { params: { id: string; mid: string } }) {
  const a = await acharMensagem(req, params, true);
  if (a instanceof Response) return a;
  const body = await req.json().catch(() => ({}));
  if (!ehReacao(body?.emoji)) return jsonSemCache({ error: "Reação inválida." }, 400);
  if (a.m.apagadaEm || a.m.autorTipo === "sistema") return jsonSemCache({ error: "Não dá para reagir a esta mensagem." }, 400);
  const reacoes = alternarReacao(lerReacoes(a.m.reacoes), body.emoji, a.u.id);
  const m = await prisma.canalMensagem.update({ where: { id: a.m.id }, data: { reacoes } });
  return jsonSemCache({ mensagem: await publicarMudanca(a.canal, m) });
}
