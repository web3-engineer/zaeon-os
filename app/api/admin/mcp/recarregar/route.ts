/**
 * POST /api/admin/mcp/recarregar (só o console do dono: Bearer ORQUESTRA_CONSOLE_TOKEN ou super-admin).
 * Refaz o aperto de mão com os conectores MCP e acerta as ferramentas sem reiniciar o servidor
 * (lib/agent/mcp-boot `recarregarMcp`). Devolve o estado, o resumo e os nomes que entraram e saíram.
 * Outra recarga (ou o boot) em curso ⇒ 409 { erro: "ocupado" }.
 */
import { json, negado } from "../../orquestra/_comum";
import { recarregarMcp } from "@/lib/agent/mcp-boot";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: Request) {
  const n = await negado(req);
  if (n) return n;
  const r = await recarregarMcp();
  if (!r.ok) return json({ erro: r.motivo }, 409);
  return json({ resumo: r.resumo, entraram: r.entraram, sairam: r.sairam, conectores: r.estado.conectores });
}
