import { NextResponse } from "next/server";
import { conviteDoUsuario } from "@/lib/estudo/convites";
import { entrarNoEstudo } from "@/lib/estudo/rota";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const a = await entrarNoEstudo(req, "convites"); if ("response" in a) return a.response;
  return NextResponse.json({ convites: await conviteDoUsuario(a.userId) });
}
