import { NextResponse } from "next/server";
import { listarEstudos, prismaDb } from "@/lib/estudo/server";
import { entrarNoGerador } from "@/lib/estudo/rota";
import { sugerir } from "@/lib/estudo/gerador/sugestoes";
import { guardarSugestoes, sugestoesGuardadas } from "@/lib/estudo/gerador/cacheSugestoes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/estudo/sugestoes — os temas do Cartão de missão, pelos últimos 10 estudos da pessoa (24 h em cache) */
export async function GET(req: Request) {
  const a = await entrarNoGerador(req, "sugestoes"); if ("response" in a) return a.response;
  const guardadas = sugestoesGuardadas(a.userId);
  if (guardadas) return NextResponse.json({ sugestoes: guardadas });
  const estudos = (await listarEstudos(await prismaDb(), a.userId).catch(() => [])).slice(0, 10).map((e) => e.titulo);
  const sugestoes = await sugerir({ estudos });
  guardarSugestoes(a.userId, sugestoes);
  return NextResponse.json({ sugestoes });
}
