/**
 * POST /api/canal/[id]/mensagem/[mid]/reacao { emoji, ligar? } — #978 PR 2 (item 8): reagir a uma mensagem.
 * Uma reação por pessoa: outra troca. Vai ao vivo (mensagem-mudou).
 * #998 PR 2 (item 15): `ligar` diz o que a pessoa quer (true põe, false tira). Antes a rota lia a mensagem, invertia e
 * regravava as reações INTEIRAS: dois toques rápidos liam o mesmo estado e a reação tirada voltava (e a de outra pessoa,
 * no mesmo instante, sumia). Agora grava só a MINHA, num comando só ($pull / $addToSet). Sem `ligar` (aba aberta com o
 * código de antes do deploy), a mesma de novo tira.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { prisma } from "@/lib/canal/server";
import { ehReacao, lerReacoes, TODAS_REACOES } from "@/lib/mensagens/acoes";
import { acharMensagem, jsonSemCache, publicarMudanca } from "@/lib/mensagens/acoesServidor";

export async function POST(req: Request, { params }: { params: { id: string; mid: string } }) {
  const a = await acharMensagem(req, params, true);
  if (a instanceof Response) return a;
  const body = await req.json().catch(() => ({}));
  if (!ehReacao(body?.emoji)) return jsonSemCache({ error: "Reação inválida." }, 400);
  if (a.m.apagadaEm || a.m.autorTipo === "sistema") return jsonSemCache({ error: "Não dá para reagir a esta mensagem." }, 400);
  const emoji: string = body.emoji, eu = a.u.id;
  const ligar = typeof body.ligar === "boolean" ? body.ligar : !lerReacoes(a.m.reacoes)[emoji]?.includes(eu);
  const tirar = Object.fromEntries(TODAS_REACOES.filter((k) => !ligar || k !== emoji).map((k) => [`reacoes.${k}`, eu]));
  await prisma.$runCommandRaw({
    update: "canal_mensagens",
    updates: [
      // a primeira reação da mensagem: o campo ainda não existe (ou é null) e o $addToSet precisa dele
      { q: { _id: { $oid: a.m.id }, reacoes: null }, u: { $set: { reacoes: {} } } },
      { q: { _id: { $oid: a.m.id } }, u: { $pull: tirar, ...(ligar ? { $addToSet: { [`reacoes.${emoji}`]: eu } } : {}) } },
    ],
  });
  const m = await prisma.canalMensagem.findUnique({ where: { id: a.m.id } });
  if (!m) return jsonSemCache({ error: "Not found" }, 404);
  return jsonSemCache({ mensagem: await publicarMudanca(a.canal, m) });
}
