/** GET /api/coletivo/[id] → a sala (só quem participa; senão 404) · DELETE ?membro=<userId> (só o dono remove) */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { entrarNoColetivo, falhaColetivo } from "@/lib/coletivo/rota";
import { lerSala, removerMembro } from "@/lib/coletivo/server";
import { dbColetivo, depsReais } from "@/lib/coletivo/reais";

type Ctx = { params: { id: string } };

export async function GET(req: Request, { params }: Ctx) {
  const e = await entrarNoColetivo(req, "ler");
  if ("response" in e) return e.response;
  const sala = await lerSala(dbColetivo(), params.id, e.userId, depsReais());
  return sala ? NextResponse.json(sala, { headers: { "Cache-Control": "no-store" } }) : falhaColetivo("not_found");
}

export async function DELETE(req: Request, { params }: Ctx) {
  const e = await entrarNoColetivo(req, "gerir");
  if ("response" in e) return e.response;
  const membro = new URL(req.url).searchParams.get("membro") ?? "";
  return (await removerMembro(dbColetivo(), params.id, e.userId, membro)) ? NextResponse.json({ ok: true }) : falhaColetivo("not_found");
}
