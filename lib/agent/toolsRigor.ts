/**
 * lib/agent/toolsRigor.ts — as conferências de rigor que só existiam como TELA na Bancada, agora chamáveis pelo agente:
 *   `rigor_do_texto`    lê um trecho de resultados e aponta causa em estudo observacional, significância sem efeito,
 *                       “quase significativo”, absolutos e amostra pequena (lib/scholar/rigorDosResultados);
 *   `conferir_numeros`  confere se cada número de um texto consta na fonte colada (lib/scholar/conferirNumeros).
 * Puras: sem rede, sem modelo, sempre registradas. O texto vem do pedido e não é guardado.
 */
import type { Finding, ToolDef, ToolResult } from "@/lib/agent/runtime";
import { rigorDosResultados, rigorEmTexto } from "@/lib/scholar/rigorDosResultados";
import { conferenciaEmTexto, conferirNumeros } from "@/lib/scholar/conferirNumeros";

export const MAX_TEXTO = 20_000;
const ok = (claim: string, titulo: string): ToolResult => ({ ok: true, findings: [{ claim, source: { title: titulo }, confidence: "alta" } as Finding], provenance: { at: new Date().toISOString() } });
const falha = (error: string): ToolResult => ({ ok: false, error, code: "bad_args", provenance: {} });
const texto = (v: unknown): string => (typeof v === "string" ? v.trim().slice(0, MAX_TEXTO) : "");
const base = { runtime: "ts" as const, risk: "read" as const, minPlan: "free" as const, timeoutMs: 5_000 };
const S = (description: string) => ({ type: "STRING" as any, description });

export function rodarRigorDoTexto(args: Record<string, unknown>): ToolResult {
  const t = texto(args?.texto);
  if (t.length < 40) return falha("passe em `texto` o trecho a conferir (pelo menos uma frase inteira de resultados ou discussão)");
  const d = String(args?.desenho ?? "").toLowerCase(), desenho = /^obs/.test(d) ? "observacional" as const : /^exp/.test(d) ? "experimental" as const : undefined;
  return ok(rigorEmTexto(rigorDosResultados(t, { desenho })).trim(), "conferência de rigor dos resultados (regras fixas, sem modelo)");
}
export function rodarConferirNumeros(args: Record<string, unknown>): ToolResult {
  const t = texto(args?.texto), f = texto(args?.fonte);
  if (!t || !f) return falha("passe `texto` (o que foi escrito) e `fonte` (o trecho original de onde os números saíram)");
  return ok(conferenciaEmTexto(conferirNumeros(t, f)).trim(), "conferência dos números contra a fonte (regras fixas, sem modelo)");
}

export const rigorDoTextoDef: ToolDef = { ...base, name: "rigor_do_texto", schema: { name: "rigor_do_texto", description: "Confere o rigor de um trecho de RESULTADOS ou DISCUSSÃO escrito pela pessoa: aponta frase que afirma causa em estudo observacional, significância sem tamanho do efeito, “quase significativo”, termos absolutos (sempre, prova) e amostra pequena, com o conselho de como reescrever. Use antes de revisar ou reescrever um parágrafo de resultados, e quando pedirem para checar se um texto científico está exagerando.", parameters: { type: "OBJECT" as any, properties: { texto: S("o trecho a conferir, como a pessoa escreveu"), desenho: S("opcional: 'observacional' ou 'experimental', quando o desenho do estudo está dito em outra parte do trabalho") }, required: ["texto"] } }, async run(args) { return rodarRigorDoTexto(args ?? {}); } };
export const conferirNumerosDef: ToolDef = { ...base, name: "conferir_numeros", schema: { name: "conferir_numeros", description: "Confere se cada NÚMERO de um texto (percentuais, médias, contagens, valores de p) consta na fonte colada: diz quais constam, quais foram arredondados e quais não aparecem na fonte. Use quando a pessoa resumiu ou citou dados de um artigo, tabela ou relatório e quer saber se os números batem.", parameters: { type: "OBJECT" as any, properties: { texto: S("o texto escrito, com os números a conferir"), fonte: S("o trecho original (artigo, tabela, relatório) de onde os números deveriam ter saído") }, required: ["texto", "fonte"] } }, async run(args) { return rodarConferirNumeros(args ?? {}); } };

export const TOOLS_RIGOR: readonly ToolDef[] = [rigorDoTextoDef, conferirNumerosDef];
