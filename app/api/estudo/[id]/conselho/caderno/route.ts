import { NextResponse } from "next/server";
import { entrarNoEstudo, mesmaOrigem, naoExiste, semPermissao } from "@/lib/estudo/rota";
import { conselhoOn } from "@/lib/conselho/flag";
import { apagarMeuCaderno, prismaConselho } from "@/lib/conselho/server";
import { papelNoEstudo, type EstudoDb } from "@/lib/estudo/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * DELETE /api/estudo/[id]/conselho/caderno — a pessoa apaga O PRÓPRIO Caderno deste estudo (o que ela contou ao
 * padrinho; decisão 11.2 do plano). Só o dela: o filtro é o `userId` da sessão. Flag desligada = 404.
 */
export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  if (!conselhoOn()) return naoExiste();
  const a = await entrarNoEstudo(req, "conselho-caderno"); if ("response" in a) return a.response;
  if (!mesmaOrigem(req)) return semPermissao();
  const db = await prismaConselho();
  if (!(await papelNoEstudo(db as unknown as EstudoDb, params.id, a.userId))) return naoExiste();
  const apagadas = await apagarMeuCaderno(db as never, params.id, a.userId);
  return NextResponse.json({ ok: true, apagadas });
}
