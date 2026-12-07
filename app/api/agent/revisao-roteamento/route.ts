/**
 * /api/agent/revisao-roteamento — a REVISÃO NOTURNA DO ROTEAMENTO (lib/agent/revisaoNoturna).
 *   POST       → cria a rodada e roda em segundo plano; devolve { id } na hora.
 *   GET ?id=…  → { status, resumo, propostas } (NUNCA os casos: eles têm o texto dos turnos).
 * Só existe com REVISAO_ROTEAMENTO=1. Bearer = REVISAO_CRON_SECRET (ou, enquanto ele não existe, o OCTA_CRON_SECRET que
 * o deploy já grava na VPS). Chamada pelo .github/workflows/revisao-roteamento.yml.
 */
import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { prisma } from "@/src/lib/prisma";
import { estadoDaRevisao, iniciarRevisao, revisaoLigada } from "@/lib/agent/revisaoNoturna/rodar";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function autorizado(req: Request): boolean {
  const segredo = (process.env.REVISAO_CRON_SECRET || process.env.OCTA_CRON_SECRET || "").trim();
  const veio = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!segredo || veio.length !== segredo.length) return false;
  return timingSafeEqual(Buffer.from(veio), Buffer.from(segredo));
}

export async function POST(req: Request) {
  if (!revisaoLigada()) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (!autorizado(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const id = await iniciarRevisao({ prisma });
  return NextResponse.json({ ok: true, id });
}

export async function GET(req: Request) {
  if (!revisaoLigada()) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (!autorizado(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!/^[a-f0-9]{24}$/i.test(id)) return NextResponse.json({ error: "id inválido" }, { status: 400 });
  const r = await estadoDaRevisao(prisma, id);
  return r ? NextResponse.json(r) : NextResponse.json({ error: "not_found" }, { status: 404 });
}
