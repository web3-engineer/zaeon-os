/** lib/mercado/resposta.ts — o banco ou a devnet não responderam: 503 com "tente de novo" (nunca um 500 cru). */
import { NextResponse } from "next/server";

export function indisponivel(onde: string, e: unknown): NextResponse {
  console.warn(`[mercado] ${onde}:`, (e as Error)?.message);
  return NextResponse.json({ error: "A devnet ou o banco não responderam agora — tente de novo em instantes.", code: "rede" }, { status: 503 });
}
