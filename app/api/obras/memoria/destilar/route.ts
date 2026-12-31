/**
 * Destilação da memória da pessoa (lib/obras/destilar).
 *   GET  → { propostas: [{ crenca, assunto, memorias: [{ id, texto }], provas }] } — só propõe, nada é gravado.
 *   POST { crenca, memorias: [id…] } → aplica UMA proposta aprovada: as memórias viram a crença (as antigas ficam superadas).
 * Sempre pela sessão. Ligada por padrão (MEMORIA_OBRAS=0 desliga).
 */
import { NextResponse } from "next/server";
import { entrar, erro } from "@/lib/obras/route-auth";
import { aplicarCrenca, proporCrencas } from "@/lib/obras/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;
const ID_MEMORIA = /^[\w:.\-]{4,200}$/;

export async function GET(req: Request) {
  const a = await entrar(req, "obras-memoria-destilar");
  if ("response" in a) return a.response;
  try { return NextResponse.json({ propostas: await proporCrencas(a.userId) }); }
  catch { return erro(503, "A destilação não respondeu agora. Tente de novo em instantes."); }
}

export async function POST(req: Request) {
  const a = await entrar(req, "obras-memoria-destilar");
  if ("response" in a) return a.response;
  const corpo = await req.json().catch(() => ({}));
  const crenca = typeof corpo?.crenca === "string" ? corpo.crenca : "";
  const ids: string[] = Array.isArray(corpo?.memorias) ? corpo.memorias.filter((v: unknown): v is string => typeof v === "string" && ID_MEMORIA.test(v)) : [];
  if (ids.length < 2 || crenca.trim().length < 40) return erro(400, "Inválido.");
  try {
    const r = await aplicarCrenca(a.userId, crenca, ids);
    if ("motivo" in r) return erro(r.motivo === "memoria_desligada" ? 503 : 409, r.motivo === "memoria_desligada" ? "A memória do agente está desligada neste servidor; nada foi mudado." : "Não deu para juntar estas memórias.");
    return NextResponse.json(r);
  } catch { return erro(503, "Não deu para juntar as memórias agora. Tente de novo em instantes."); }
}
