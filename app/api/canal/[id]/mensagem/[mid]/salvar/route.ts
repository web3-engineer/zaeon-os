/**
 * POST /api/canal/[id]/mensagem/[mid]/salvar { salva } — #991 PR 2 (item 7): salvar uma mensagem para revisar (ou tirar).
 * Como o "Salvar para depois" do Slack e as favoritas do WhatsApp: só quem salvou sabe — não vai ao vivo para ninguém.
 * Basta poder LER a conversa. Grava só o id de quem salvou na mensagem ($addToSet / $pull: dois salvando juntos não se
 * apagam).
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { prisma } from "@/lib/canal/server";
import { acharMensagem, jsonSemCache } from "@/lib/mensagens/acoesServidor";

export async function POST(req: Request, { params }: { params: { id: string; mid: string } }) {
  const a = await acharMensagem(req, params, false);
  if (a instanceof Response) return a;
  const body = await req.json().catch(() => ({}));
  if (typeof body?.salva !== "boolean") return jsonSemCache({ error: "Diga se é para salvar ou tirar." }, 400);
  if (body.salva && (a.m.apagadaEm || a.m.autorTipo === "sistema")) return jsonSemCache({ error: "Não dá para salvar esta mensagem." }, 400);
  await prisma.$runCommandRaw({
    update: "canal_mensagens",
    updates: [{ q: { _id: { $oid: a.m.id } }, u: body.salva ? { $addToSet: { salvaPor: a.u.id } } : { $pull: { salvaPor: a.u.id } } }],
  });
  return jsonSemCache({ ok: true, salva: body.salva });
}
