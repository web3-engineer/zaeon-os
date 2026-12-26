/**
 * GET /api/canal/[id]/anexo/[aid] — #991 PR 2 (item 13): abrir o PDF mandado na conversa (`?baixar=1` baixa).
 * Só quem lê a conversa. Sempre como PDF ou, #998 PR 2, como a foto que é (nunca como página), sem cache compartilhado.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { prisma, sessaoUsuario, exigirFlag, isObjectId } from "@/lib/canal/server";
import { podeLer } from "@/lib/canal/gate";
import { jsonSemCache } from "@/lib/mensagens/acoesServidor";
import { abrirAnexo, disposicao } from "@/lib/mensagens/anexosServidor";

export async function GET(req: Request, { params }: { params: { id: string; aid: string } }) {
  const off = exigirFlag(); if (off) return off;
  const u = await sessaoUsuario();
  if (!u) return jsonSemCache({ error: "Unauthorized" }, 401);
  if (!isObjectId(params.id) || !isObjectId(params.aid)) return jsonSemCache({ error: "Not found" }, 404);
  const canal = await prisma.canal.findUnique({ where: { id: params.id } });
  if (!canal || !podeLer(canal, u.id)) return jsonSemCache({ error: "Not found" }, 404);
  const a = await abrirAnexo(params.aid, canal.id);
  if (!a) return jsonSemCache({ error: "Not found" }, 404);
  const baixar = new URL(req.url).searchParams.get("baixar") === "1";
  return new Response(a.corpo, {
    headers: {
      "Content-Type": a.tipo,
      "Content-Length": String(a.info.bytes),
      "Content-Disposition": disposicao(a.info.nome, baixar, a.tipo),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=3600",
    },
  });
}
