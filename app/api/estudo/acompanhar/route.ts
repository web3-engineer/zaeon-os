/**
 * POST /api/estudo/acompanhar — o tick do ACOMPANHANTE do Conselho (interno: `x-internal-token`). Chamado pelo
 * `server.js` a cada N min. Barato: lê sinais, decide o degrau e ENFILEIRA os contatos; quem compõe e manda é o job.
 *   ?seco=1[&userId=…] → devolve o TEXTO que seria mandado, sem gravar nem mandar nada.
 * Flag desligada (`ESTUDO_ACOMPANHAR`) = 404.
 */
import { NextResponse } from "next/server";
import { internalAuthorized } from "@/lib/whatsapp/internal-auth";
import { acompanharOn } from "@/lib/conselho/flag";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ID = /^[a-f0-9]{24}$/i;

export async function POST(req: Request) {
  if (!acompanharOn()) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!internalAuthorized(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const q = new URL(req.url).searchParams;
  const userId = q.get("userId") ?? undefined;
  if (userId && !ID.test(userId)) return NextResponse.json({ error: "Inválido" }, { status: 400 });
  const [{ rodarCiclo }, { depsCicloReais }] = await Promise.all([import("@/lib/conselho/acompanhar/ciclo"), import("@/lib/conselho/deps.server")]);
  try {
    return NextResponse.json(await rodarCiclo(await depsCicloReais(), { seco: q.get("seco") === "1", userId }));
  } catch (e) {
    console.error("[acompanhar] ciclo falhou:", (e as Error)?.message);
    return NextResponse.json({ error: "falha" }, { status: 500 });
  }
}
