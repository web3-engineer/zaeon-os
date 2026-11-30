/**
 * GET /api/mercado/carteira — a carteira Zaeon da pessoa na devnet (cria e abastece no 1º uso).
 *   → { endereco, saldoSol, abastecida, explorer } · 401 anônimo · 404 marketplace desligado.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/prisma";
import { guard } from "@/src/lib/ratelimit";
import { studioUid } from "@/lib/studio/auth";
import { exigirMercado } from "@/lib/mercado/flags";
import { garantirCarteira, type DbCarteira } from "@/lib/mercado/carteira";
import { depsCarteiraReais } from "@/lib/mercado/rede";
import { linkDoSolscan } from "@/lib/cyber/carteira";

export async function GET(req: Request) {
  const off = exigirMercado(); if (off) return off;
  const uid = await studioUid();
  if (!uid) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const rl = await guard(req, "mercado-carteira", "ai-light");
  if (!rl.ok) return rl.response;
  try {
    const c = await garantirCarteira(prisma as unknown as DbCarteira, uid, depsCarteiraReais());
    return NextResponse.json({ ...c, explorer: linkDoSolscan(c.endereco, "devnet") }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.warn("[mercado] carteira:", (e as Error)?.message);
    return NextResponse.json({ error: "Não consegui abrir sua carteira agora." }, { status: 503 });
  }
}
