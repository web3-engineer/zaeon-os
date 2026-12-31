/**
 * Porta de entrada das rotas /api/obras/*: chave MEMORIA_OBRAS, limite de uso e SESSÃO (o userId nunca vem do cliente).
 * Mesma disciplina de lib/map/route-auth.
 */
import { NextResponse } from "next/server";
import { guard } from "@/src/lib/ratelimit";
import { resolveUserId } from "@/lib/agent/transcript";
import { memoriaObrasOn } from "./server";

export async function entrar(req: Request, bucket: string): Promise<{ userId: string } | { response: Response }> {
  if (!memoriaObrasOn()) return { response: NextResponse.json({ error: "Not found" }, { status: 404 }) };
  const rl = await guard(req, bucket, "ai-light");
  if (!rl.ok) return { response: rl.response };
  const userId = await resolveUserId().catch(() => null);
  if (!userId) return { response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  return { userId };
}

export const erro = (status: number, error: string): Response => NextResponse.json({ error }, { status });
export const ID_OBRA = /^[a-f0-9]{24}$/i;
