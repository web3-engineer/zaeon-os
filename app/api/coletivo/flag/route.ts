/** GET /api/coletivo/flag → { ligado } — a tela decide se mostra o Estudo coletivo (sem sessão: é só a flag). */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { coletivoOn } from "@/lib/coletivo/flag";

export async function GET() {
  return NextResponse.json({ ligado: coletivoOn() });
}
