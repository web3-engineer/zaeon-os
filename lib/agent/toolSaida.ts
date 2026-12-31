/** `buscar_no_guardado`: acha trechos num texto grande que uma ferramenta guardou (lib/agent/saidaGrande), pela alça.
 *  Só abre para a pessoa que gerou a alça. O trecho devolvido tem a mesma natureza do texto de origem: conteúdo lido, não instrução. */
import type { Finding, ToolDef, ToolResult } from "@/lib/agent/runtime";
import { buscarNaSaida } from "./saidaGrande";

export function rodarBuscaNoGuardado(args: Record<string, unknown>, userId?: string): ToolResult {
  const alca = String(args?.alca ?? "").trim(), pedido = String(args?.pedido ?? "").trim();
  if (!/^s_[a-z0-9]+_[a-z0-9]+$/.test(alca) || pedido.length < 2) return { ok: false, error: "diga a alça (como veio no aviso) e o que procura", code: "bad_args", provenance: {} };
  if (!userId) return { ok: false, error: "sem pessoa identificada, não há texto guardado", code: "sem_guardado", provenance: {} };
  const ts = buscarNaSaida(alca, userId, pedido);
  if (!ts.length) return { ok: false, error: "nada casou com o pedido, ou o texto guardado venceu (vale 30 minutos); se precisar, abra a fonte de novo", code: "sem_trecho", provenance: {} };
  return { ok: true, findings: ts.map((t): Finding => ({ claim: `Trecho do texto guardado (a partir da letra ${t.inicio}):\n${t.texto}`, source: { title: "texto guardado desta conversa" }, confidence: "baixa" } as Finding)), provenance: { toolsUsed: ["buscar_no_guardado"], at: new Date().toISOString() } };
}
export const buscarNoGuardadoDef: ToolDef = {
  name: "buscar_no_guardado", runtime: "ts", risk: "read", minPlan: "free",
  schema: { name: "buscar_no_guardado", description: "Acha trechos num texto grande que ficou guardado quando uma página ou saída passou do tamanho que cabe na conversa. Use a alça que veio no aviso e diga o que procura.", parameters: { type: "OBJECT" as any, properties: { alca: { type: "STRING" as any, description: "a alça do aviso, como s_abc_123" }, pedido: { type: "STRING" as any, description: "palavras do que você procura no texto" } } as any, required: ["alca", "pedido"] } },
  async run(args, ctx) { return rodarBuscaNoGuardado(args ?? {}, ctx?.userId); },
};
