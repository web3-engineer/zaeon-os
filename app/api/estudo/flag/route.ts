import { NextResponse } from "next/server";
import { estudoArtefatoOn, estudoCursoOn } from "@/lib/estudo/flag";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** sem sessão: o cliente só quer saber se o estudo como artefato está ligado (e se o estudo revisado vira curso) */
export async function GET() {
  return NextResponse.json({ ligado: estudoArtefatoOn(), curso: estudoCursoOn() });
}
