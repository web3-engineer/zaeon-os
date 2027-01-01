/**
 * GET /api/ai/figura/<id> — a figura que o código da agente desenhou (lib/agent/figurasDoCodigo-server).
 * Sempre pela sessão: só quem gerou abre. Quem não é o dono recebe o mesmo 404 de uma figura que não existe.
 */
import { NextResponse } from "next/server";
import { resolveUserId } from "@/lib/agent/transcript";
import { lerFigura } from "@/lib/agent/figurasDoCodigo-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const userId = await resolveUserId().catch(() => null);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const bytes = await lerFigura(String(params?.id ?? ""), userId);
  if (!bytes) return NextResponse.json({ error: "Figura não encontrada." }, { status: 404 });
  return new NextResponse(new Uint8Array(bytes), { status: 200, headers: { "Content-Type": "image/png", "Content-Length": String(bytes.length), "X-Content-Type-Options": "nosniff", "Content-Disposition": "inline", "Cache-Control": "private, no-store", Vary: "Cookie" } });
}
