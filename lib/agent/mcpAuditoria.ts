/**
 * AUDITORIA DAS CHAMADAS MCP: cada vez que o agente usa uma ferramenta de um conector de fora, fica um registro de
 * QUEM (id da conta), QUAL ferramenta, com que risco, quanto demorou e como terminou. Dos argumentos fica só a FORMA
 * (nome de cada campo, tipo e tamanho), nunca o valor: o que a pessoa perguntou não vai para o log.
 * O registro sai como uma linha `[mcp-auditoria] {json}` no log do servidor (que o Docker guarda) e fica também
 * num anel em memória das últimas chamadas, para o resumo do /api/health. Não grava em banco.
 */
export type RegistroMcp = {
  em: string; conector: string; tool: string; risco: string; ok: boolean; ms: number;
  userId?: string; canalId?: string; codigo?: string; args: Record<string, string>;
};

export const MAX_REGISTROS = 500;
const g = globalThis as unknown as { __zaeonMcpAuditoria?: RegistroMcp[] };
const anel = (): RegistroMcp[] => (g.__zaeonMcpAuditoria ??= []);

/** a forma de um valor, sem o valor: "texto(42)", "número", "lista(3)", "objeto(2)", "sim/não", "vazio" */
export function formaDoValor(v: unknown): string {
  if (v == null) return "vazio";
  if (typeof v === "string") return `texto(${v.length})`;
  if (typeof v === "number") return "número";
  if (typeof v === "boolean") return "sim/não";
  if (Array.isArray(v)) return `lista(${v.length})`;
  if (typeof v === "object") return `objeto(${Object.keys(v as object).length})`;
  return typeof v;
}
/** só os nomes dos campos (até 20, cada nome até 40 letras) e a forma de cada um */
export function formaDosArgs(args: unknown): Record<string, string> {
  if (!args || typeof args !== "object" || Array.isArray(args)) return {};
  return Object.fromEntries(Object.entries(args as Record<string, unknown>).slice(0, 20).map(([k, v]) => [k.slice(0, 40), formaDoValor(v)]));
}

export function registrarChamadaMcp(r: Omit<RegistroMcp, "em" | "args"> & { args: unknown; em?: string }, log: (linha: string) => void = console.info): RegistroMcp {
  const reg: RegistroMcp = { ...r, em: r.em ?? new Date().toISOString(), args: formaDosArgs(r.args) };
  const a = anel(); a.push(reg); if (a.length > MAX_REGISTROS) a.splice(0, a.length - MAX_REGISTROS);
  try { log(`[mcp-auditoria] ${JSON.stringify(reg)}`); } catch { /* o log nunca derruba a chamada */ }
  return reg;
}

export const ultimasChamadasMcp = (n = 50): RegistroMcp[] => anel().slice(-n).reverse();

/** para o /api/health: só contagens, sem conta nem argumento */
export function resumoDaAuditoriaMcp(): { total: number; falhas: number; porConector: Record<string, number>; ultima: string | null } {
  const a = anel(), porConector: Record<string, number> = {};
  for (const r of a) porConector[r.conector] = (porConector[r.conector] ?? 0) + 1;
  return { total: a.length, falhas: a.filter((r) => !r.ok).length, porConector, ultima: a.length ? a[a.length - 1].em : null };
}
export const _zerarAuditoriaMcp = () => { g.__zaeonMcpAuditoria = []; };
