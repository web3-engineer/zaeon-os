/**
 * lib/metrics/processo.ts — MÉTRICAS DO APP PRINCIPAL, no formato de texto do Prometheus (o gateway já tinha as dele;
 * o app não tinha nenhuma). Contadores e durações ficam NA MEMÓRIA DO PROCESSO (globalThis, pelo mesmo motivo do
 * registro de ferramentas: boot e rotas podem carregar cópias deste módulo) e zeram quando o servidor reinicia, que é
 * o que um contador do Prometheus espera. Rótulo NUNCA leva pessoa, conversa nem texto: só nomes fixos do código
 * (ferramenta, resultado). O número de séries tem teto: passou, a série nova é descartada e contada.
 */
type Rotulos = Readonly<Record<string, string>>;
type Serie = { nome: string; rotulos: Rotulos; valor: number };
const g = globalThis as unknown as { __zaeonMetricas?: Map<string, Serie>; __zaeonMetricasDescartadas?: number };
const series = (): Map<string, Serie> => (g.__zaeonMetricas ??= new Map());

export const MAX_SERIES = 400;
const NOME = /^[a-z_][a-z0-9_]{0,79}$/;
/** valor de rótulo: curto e sem o que quebra a linha do formato */
export const limparRotulo = (v: unknown): string => String(v ?? "").replace(/[\\"\n\r]/g, "_").slice(0, 80);
const chave = (nome: string, r: Rotulos) => `${nome}{${Object.keys(r).sort().map((k) => `${k}="${r[k]}"`).join(",")}}`;

function somar(nome: string, rotulos: Rotulos, n: number): void {
  if (!NOME.test(nome) || !Number.isFinite(n)) return;
  const r: Record<string, string> = {};
  for (const [k, v] of Object.entries(rotulos)) if (NOME.test(k)) r[k] = limparRotulo(v);
  const m = series(), c = chave(nome, r), s = m.get(c);
  if (s) { s.valor += n; return; }
  if (m.size >= MAX_SERIES) { g.__zaeonMetricasDescartadas = (g.__zaeonMetricasDescartadas ?? 0) + 1; return; }
  m.set(c, { nome, rotulos: r, valor: n });
}
/** contador: só sobe */
export function contar(nome: string, rotulos: Rotulos = {}, n = 1): void { if (n >= 0) somar(nome, rotulos, n); }
/** duração em segundos: guarda soma e quantidade (média = soma / quantidade; sem faixas, para não multiplicar séries) */
export function observarSegundos(nome: string, rotulos: Rotulos, segundos: number): void {
  if (!(segundos >= 0)) return;
  somar(`${nome}_sum`, rotulos, segundos); somar(`${nome}_count`, rotulos, 1);
}
/** uma chamada de ferramenta do agente: nome da ferramenta (conector MCP vira um nome só) e resultado */
export function contarFerramenta(ferramenta: string, ok: boolean, ms: number): void {
  const nome = ferramenta.startsWith("mcp:") ? ferramenta.split(":").slice(0, 2).join(":") : ferramenta;
  contar("zaeon_ferramenta_chamadas_total", { ferramenta: nome, resultado: ok ? "ok" : "falha" });
  observarSegundos("zaeon_ferramenta_duracao_segundos", { ferramenta: nome }, Math.max(0, ms) / 1000);
}

export type Medida = { nome: string; valor: number; ajuda: string };
/** o texto que o Prometheus lê: medidas do instante (gauge) primeiro, depois os contadores guardados */
export function textoDasMetricas(medidas: readonly Medida[] = []): string {
  const linhas: string[] = [];
  for (const m of medidas) if (NOME.test(m.nome) && Number.isFinite(m.valor)) linhas.push(`# HELP ${m.nome} ${m.ajuda.replace(/\n/g, " ")}`, `# TYPE ${m.nome} gauge`, `${m.nome} ${m.valor}`);
  const porNome = new Map<string, Serie[]>();
  for (const s of series().values()) porNome.set(s.nome, [...(porNome.get(s.nome) ?? []), s]);
  for (const nome of [...porNome.keys()].sort()) {
    linhas.push(`# TYPE ${nome} ${nome.endsWith("_total") || nome.endsWith("_count") || nome.endsWith("_sum") ? "counter" : "gauge"}`);
    for (const s of porNome.get(nome)!) { const r = Object.keys(s.rotulos).sort().map((k) => `${k}="${s.rotulos[k]}"`).join(","); linhas.push(`${nome}${r ? `{${r}}` : ""} ${s.valor}`); }
  }
  linhas.push("# TYPE zaeon_metricas_series_descartadas_total counter", `zaeon_metricas_series_descartadas_total ${g.__zaeonMetricasDescartadas ?? 0}`);
  return linhas.join("\n") + "\n";
}
/** SÓ PARA TESTES */
export function _zerarMetricas(): void { g.__zaeonMetricas = new Map(); g.__zaeonMetricasDescartadas = 0; }
