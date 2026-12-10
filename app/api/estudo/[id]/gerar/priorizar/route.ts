import { prismaDb, papelNoEstudo } from "@/lib/estudo/server";
import { entrarNoGerador, invalido, mesmaOrigem, naoExiste, semPermissao } from "@/lib/estudo/rota";
import type { Geracao } from "@/lib/estudo/gerador/criar";
import { priorizarNaFila } from "@/lib/queue/estudoGerar";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/estudo/[id]/gerar/priorizar { noId } — alguém do grupo abriu uma lição ainda vazia: ela passa na frente na fila */
export async function POST(req: Request, ctx: { params: { id: string } }) {
  const a = await entrarNoGerador(req, "priorizar"); if ("response" in a) return a.response;
  if (!mesmaOrigem(req)) return semPermissao();
  const r = await papelNoEstudo(await prismaDb(), ctx.params.id, a.userId);
  if (!r) return naoExiste();
  const body = await req.json().catch(() => ({}));
  const noId = typeof body?.noId === "string" ? body.noId : "";
  const ordem = ((r.estudo as { geracao?: unknown }).geracao as Geracao | null | undefined)?.ordem ?? [];
  if (!noId || !ordem.includes(noId)) return invalido();
  await priorizarNaFila(ctx.params.id, noId);
  return new Response(null, { status: 204 });
}
