/**
 * POST /api/mensagens/removido { canalId } — #1026 PR 2 (item 18): fechei o aviso "Ana removeu você do grupo".
 * Só mexe no cursor de quem pede (ela já não está no grupo, então não há o que conferir nele). Flag MENSAGENS.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { isObjectId, sessaoUsuario } from "@/lib/canal/server";
import { mesmaOrigem } from "@/lib/estudo/rota";
import { jsonSemCache } from "@/lib/mensagens/acoesServidor";
import { exigirMensagens } from "@/lib/mensagens/flags";
import { esquecerRemovido } from "@/lib/mensagens/removido";

export async function POST(req: Request) {
  const off = exigirMensagens(); if (off) return off;
  if (!mesmaOrigem(req)) return jsonSemCache({ error: "Forbidden" }, 403);
  const u = await sessaoUsuario();
  if (!u) return jsonSemCache({ error: "Unauthorized" }, 401);
  const b = (await req.json().catch(() => ({}))) as { canalId?: unknown };
  if (!isObjectId(b?.canalId)) return jsonSemCache({ error: "Inválido" }, 400);
  await esquecerRemovido(b.canalId as string, [u.id]);
  return jsonSemCache({ ok: true });
}
