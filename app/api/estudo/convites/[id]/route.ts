import { NextResponse } from "next/server";
import { responderConviteEstudo } from "@/lib/estudo/convites";
import { entrarNoEstudo, falhaEstudo, invalido, naoExiste } from "@/lib/estudo/rota";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const a = await entrarNoEstudo(req, "convite-responder"); if ("response" in a) return a.response;
  const body = await req.json().catch(() => ({}));
  if (typeof body?.aceitar !== "boolean") return invalido();
  try {
    const r = await responderConviteEstudo(params.id, a.userId, body.aceitar);
    return r.ok ? NextResponse.json({ ok: true }) : falhaEstudo(r.reason);
  } catch {
    return naoExiste(); // estudo indisponível (dono mudou / sumiu) dentro da transação
  }
}
