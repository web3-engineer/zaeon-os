/**
 * POST /api/canal/[id]/fixada { mensagemId: string | null } — #998 PR 2 (item 11): fixa uma mensagem no topo da conversa
 * (null desafixa). Uma por conversa: fixar outra troca. Vale para todos, e qualquer pessoa da conversa pode fixar e
 * desafixar (como no WhatsApp). Vai ao vivo (EV_FIXADA).
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { prisma, sessaoUsuario, exigirFlag, isObjectId } from "@/lib/canal/server";
import { podeEscrever } from "@/lib/canal/gate";
import { EV_FIXADA, publicarPusher } from "@/lib/canal/realtime";
import { mesmaOrigem } from "@/lib/estudo/rota";
import { jsonSemCache } from "@/lib/mensagens/acoesServidor";
import { fixadaDoCanal } from "@/lib/mensagens/fixadaServidor";

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const off = exigirFlag(); if (off) return off;
  if (!mesmaOrigem(req)) return jsonSemCache({ error: "Forbidden" }, 403);
  const u = await sessaoUsuario();
  if (!u) return jsonSemCache({ error: "Unauthorized" }, 401);
  if (!isObjectId(params.id)) return jsonSemCache({ error: "Not found" }, 404);
  const canal = await prisma.canal.findUnique({ where: { id: params.id } });
  if (!canal || !podeEscrever(canal, u.id)) return jsonSemCache({ error: "Not found" }, 404);
  const body = await req.json().catch(() => ({}));
  const mid = body?.mensagemId;
  if (mid !== null && !isObjectId(mid)) return jsonSemCache({ error: "Mensagem inválida." }, 400);
  if (mid) {
    const m = await prisma.canalMensagem.findFirst({ where: { id: mid, canalId: canal.id } });
    if (!m || (m.apagadaPara ?? []).includes(u.id)) return jsonSemCache({ error: "Not found" }, 404);
    if (m.apagadaEm || m.autorTipo === "sistema") return jsonSemCache({ error: "Não dá para fixar esta mensagem." }, 400);
  }
  const data = { fixadaId: mid as string | null, fixadaPor: mid ? u.id : null };
  await prisma.canal.updateMany({ where: { id: canal.id }, data });
  const fixada = await fixadaDoCanal({ ...canal, ...data }, u.id);
  await publicarPusher(canal.id, EV_FIXADA, { fixada });
  return jsonSemCache({ fixada });
}
