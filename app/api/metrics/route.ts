/**
 * GET /api/metrics — as métricas do app principal no formato de texto do Prometheus (lib/metrics/processo).
 * Só com o Bearer ORQUESTRA_CONSOLE_TOKEN ou sessão de super-admin: os números mostram o uso do servidor.
 * Traz medidas do instante (memória, tempo no ar, ferramentas registradas) e os contadores desde o último reinício.
 * Nenhum rótulo leva pessoa, conversa nem texto.
 */
import { autorizar } from "@/lib/orquestra/console";
import { textoDasMetricas, type Medida } from "@/lib/metrics/processo";
import { listTools } from "@/lib/agent/runtime";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: Request) {
  if (!(await autorizar(req))) return new Response("nao_autorizado\n", { status: 401, headers: { "Cache-Control": "no-store" } });
  const mem = process.memoryUsage(), tools = listTools();
  const medidas: Medida[] = [
    { nome: "zaeon_processo_no_ar_segundos", valor: Math.round(process.uptime()), ajuda: "Segundos desde que este processo subiu." },
    { nome: "zaeon_processo_memoria_rss_bytes", valor: mem.rss, ajuda: "Memória residente do processo." },
    { nome: "zaeon_processo_memoria_heap_usada_bytes", valor: mem.heapUsed, ajuda: "Heap do Node em uso." },
    { nome: "zaeon_ferramentas_registradas", valor: tools.length, ajuda: "Ferramentas do agente registradas neste processo." },
    { nome: "zaeon_ferramentas_mcp_registradas", valor: tools.filter((t) => t.runtime === "mcp").length, ajuda: "Ferramentas vindas de conectores MCP." },
  ];
  return new Response(textoDasMetricas(medidas), { headers: { "Content-Type": "text/plain; version=0.0.4; charset=utf-8", "Cache-Control": "no-store" } });
}
