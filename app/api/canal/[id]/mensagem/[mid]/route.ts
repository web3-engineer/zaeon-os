/**
 * /api/canal/[id]/mensagem/[mid] — #978 PR 2 (item 9): editar e apagar uma mensagem (lib/mensagens/acoes).
 *   PATCH  { texto }        → edita a MINHA mensagem, até 15 min depois de enviar (fica "editada")
 *   DELETE ?para=mim        → some só da minha tela (qualquer mensagem)
 *   DELETE ?para=todos      → a MINHA mensagem, até 24 h: vira "Mensagem apagada" para todos
 * Nada sai do banco: apagar só marca (apagadaPara / apagadaEm). Editar e apagar para todos vão ao vivo (mensagem-mudou).
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { prisma } from "@/lib/canal/server";
import { podeApagarParaTodos, podeEditar, MAX_TEXTO_MENSAGEM } from "@/lib/mensagens/acoes";
import { acharMensagem, jsonSemCache, publicarMudanca } from "@/lib/mensagens/acoesServidor";

export async function PATCH(req: Request, { params }: { params: { id: string; mid: string } }) {
  const a = await acharMensagem(req, params, true);
  if (a instanceof Response) return a;
  const body = await req.json().catch(() => ({}));
  const texto = String(body?.texto ?? "").trim();
  if (!texto) return jsonSemCache({ error: "Mensagem vazia." }, 400);
  if (texto.length > MAX_TEXTO_MENSAGEM) return jsonSemCache({ error: `Máximo de ${MAX_TEXTO_MENSAGEM} caracteres.` }, 413);
  if (a.m.enquete) return jsonSemCache({ error: "A enquete não dá para editar." }, 400);
  if (!podeEditar(a.m, a.u.id)) return jsonSemCache({ error: "Só dá para editar a sua mensagem nos primeiros 15 minutos." }, 403);
  if (texto === a.m.texto) return jsonSemCache({ mensagem: await publicarMudanca(a.canal, a.m) });
  const m = await prisma.canalMensagem.update({ where: { id: a.m.id }, data: { texto, editadaEm: new Date() } });
  return jsonSemCache({ mensagem: await publicarMudanca(a.canal, m) });
}

export async function DELETE(req: Request, { params }: { params: { id: string; mid: string } }) {
  const para = new URL(req.url).searchParams.get("para");
  if (para !== "mim" && para !== "todos") return jsonSemCache({ error: "Diga para quem apagar (mim ou todos)." }, 400);
  const a = await acharMensagem(req, params, para === "todos");
  if (a instanceof Response) return a;
  if (para === "mim") {
    await prisma.canalMensagem.update({ where: { id: a.m.id }, data: { apagadaPara: { push: a.u.id } } });
    return jsonSemCache({ ok: true, para });
  }
  if (!podeApagarParaTodos(a.m, a.u.id)) return jsonSemCache({ error: "Só dá para apagar para todos a sua mensagem, nas primeiras 24 horas." }, 403);
  const m = await prisma.canalMensagem.update({ where: { id: a.m.id }, data: { apagadaEm: new Date() } });
  return jsonSemCache({ ok: true, para, mensagem: await publicarMudanca(a.canal, m) });
}
