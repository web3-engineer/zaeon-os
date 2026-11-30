/**
 * GET /api/blueprint?scopeId=<conversa> → { blueprint | null } — o blueprint da MINHA conversa (a aba Blueprint da sala do
 * estudo, components/estudo/SalaEstudos).
 * GET /api/blueprint?limite=40 → { blueprints, temMais } — os BLUEPRINTS da pessoa (um por conversa que virou estudo), pro
 * seletor no topo da Sala de Estudos, os mais recentes primeiro. `temMais`: há mais depois deles ("ver mais" — #683).
 * lib/blueprint/server. Flag BLUEPRINT_PRATICO (off = 404).
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { POR_PAGINA, blueprintDaConversa, listarPagina } from "@/lib/blueprint/server";
import { sanitizeScopeId } from "@/lib/cartolina/scope";
import { blueprintOn } from "@/lib/blueprint/tipos";
import { entrarNoBoard, falhaBoard } from "@/lib/estudos/rota";

export async function GET(req: Request) {
  if (!blueprintOn()) return falhaBoard("not_found");
  const a = await entrarNoBoard(req, "blueprint-lista"); if ("response" in a) return a.response;
  const qs = new URL(req.url).searchParams;
  if (qs.has("scopeId")) {
    const scopeId = sanitizeScopeId(qs.get("scopeId"));
    if (!scopeId) return falhaBoard("invalid");
    return NextResponse.json({ blueprint: await blueprintDaConversa(a.userId, scopeId) });
  }
  const limite = Number(qs.get("limite")) || POR_PAGINA;
  return NextResponse.json(await listarPagina(a.userId, limite));
}
