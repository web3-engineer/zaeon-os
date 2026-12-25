/**
 * POST /api/estudo/verificar — o relógio de reserva do Conselho que verifica os estudos (interno: `x-internal-token`).
 * Chamado pelo `server.js` a cada N min. Só põe na fila o que falhou, ficou parcial ou é antigo (lib/estudo/verificar/varredura);
 * o disparo normal acontece quando a lição é gerada. Flag desligada (`ESTUDO_VERIFICAR`) = 404.
 */
import { NextResponse } from "next/server";
import { internalAuthorized } from "@/lib/whatsapp/internal-auth";
import { verificarOn } from "@/lib/estudo/verificar/flag";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!verificarOn()) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!internalAuthorized(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const [{ varrer }, { enfileirarVerificacao }, { prisma }] = await Promise.all([import("@/lib/estudo/verificar/varredura"), import("@/lib/queue/estudoVerificar"), import("@/src/lib/prisma")]);
  try {
    return NextResponse.json(await varrer({ db: prisma as never, enfileirar: enfileirarVerificacao }));
  } catch (e) {
    console.error("[estudo-verificar] varredura falhou:", (e as Error)?.message);
    return NextResponse.json({ error: "falha" }, { status: 500 });
  }
}
