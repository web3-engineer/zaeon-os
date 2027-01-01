/**
 * scripts/mcp-pino.ts — confere um conector MCP do catálogo: liga, lista as ferramentas e imprime a impressão
 * digital de cada uma, o que mudou desde o pino guardado e o pino novo, pronto para colar em lib/agent/mcp.ts.
 *
 *   npx tsx scripts/mcp-pino.ts              # lista os conectores do catálogo
 *   npx tsx scripts/mcp-pino.ts scholar      # confere um (precisa do servidor dele no ar)
 *
 * Só lê: não registra ferramenta, não chama nenhuma, não grava nada. Sai com 1 quando algo mudou desde o pino.
 */
import { MCP_CATALOG, testConnection } from "../lib/agent/mcp";
import { compararComPino, relatorioDoPino } from "../lib/agent/mcpImpressao";

async function main() {
  const nome = process.argv[2];
  if (!nome) { console.log(`Conectores do catálogo: ${MCP_CATALOG.map((c) => `${c.name}${c.pino ? " (com pino)" : ""}`).join(", ")}`); return; }
  const cfg = MCP_CATALOG.find((c) => c.name === nome);
  if (!cfg) { console.error(`"${nome}" não está no catálogo. Rode sem nome para ver a lista.`); process.exit(2); }
  const h = await testConnection(cfg);
  if (h.status !== "conectado" || !h.tools) { console.error(`Não consegui ligar em ${nome}: ${h.status}${h.motivo ? ` (${h.motivo})` : ""}`); process.exit(2); }
  console.log(relatorioDoPino(nome, h.tools, cfg.pino));
  if (cfg.pino) { const c = compararComPino(h.tools, cfg.pino); if (c.mudadas.length || c.novas.length || c.sumidas.length) process.exit(1); }
}
main().catch((e) => { console.error(e?.message ?? e); process.exit(2); });
