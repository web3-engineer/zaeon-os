/**
 * "O QUE EU FARIA": POST { prompt, surface? } → { modo, intencao, passos: [..], revisoes }.
 * Classifica o pedido e monta o plano, e para aí: nenhuma ferramenta roda, nada é escrito nem guardado
 * (lib/agent/trajectory planejarSemRodar). Sempre pela sessão, com limite de uso.
 */
import { NextResponse } from "next/server";
import { guard } from "@/src/lib/ratelimit";
import { resolveUserId } from "@/lib/agent/transcript";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
const SALAS = new Set(["pesquisa", "sala-de-estudos", "estudos"]);

export async function POST(req: Request) {
  const rl = await guard(req, "chat-previa", "ai-light");
  if (!rl.ok) return rl.response;
  const userId = await resolveUserId().catch(() => null);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => null);
  const prompt = typeof body?.prompt === "string" ? body.prompt.trim().slice(0, 4000) : "";
  if (prompt.length < 3) return NextResponse.json({ error: "Escreva o pedido primeiro." }, { status: 400 });
  const surface = SALAS.has(body?.surface) ? String(body.surface) : "sala-de-estudos";
  try {
    const [{ buildHarnessDeps }, { planejarSemRodar }] = await Promise.all([import("@/lib/agent/aura-harness"), import("@/lib/agent/trajectory")]);
    const hctx: any = { userId, activeTab: surface, plan: "free", execMode: "auto", currentGoal: prompt.slice(0, 200) };
    return NextResponse.json(await planejarSemRodar(prompt, hctx, buildHarnessDeps(hctx, { ledger: { agentKey: "aura", userId, surface: "estudos", phase: "previa-do-plano" } as any })));
  } catch {
    return NextResponse.json({ error: "Não consegui montar o plano agora. Tente de novo em instantes." }, { status: 503 });
  }
}
