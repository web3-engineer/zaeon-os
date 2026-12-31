/**
 * lib/llm/ferramentas.ts — a declaração de FERRAMENTA (function calling) da Zaeon, sem SDK de provedor. PURO.
 *
 * As ferramentas do app nasceram no formato do Gemini (`{ name, description, parameters }`, com os tipos do
 * schema em MAIÚSCULAS: "OBJECT", "STRING"…). O formato fica — é o que as ~40 tools já escrevem —, e este
 * arquivo traduz para o que o gateway fala (OpenAI `tools`), que é como o Claude e os modelos locais recebem.
 */

/** Uma ferramenta que o modelo pode chamar. `parameters` é JSON Schema (tipos em maiúsculas ou minúsculas). */
export type DeclaracaoFerramenta = { name: string; description?: string; parameters?: any };
/** O que o modelo pediu para chamar. */
export type ChamadaFerramenta = { nome: string; args: Record<string, unknown> };

const TIPOS = new Set(["object", "string", "integer", "number", "boolean", "array", "null"]);

/** Schema no dialeto do Gemini → JSON Schema comum: tipos em minúsculas, sem os campos que só o Gemini conhece. */
export function esquemaJson(s: unknown): unknown {
  if (Array.isArray(s)) return s.map(esquemaJson);
  if (!s || typeof s !== "object") return s;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(s as Record<string, unknown>)) {
    if (k === "nullable" || k === "format" && v === "enum") continue;          // dialeto do Gemini
    if (k === "type" && typeof v === "string") { const t = v.toLowerCase(); out.type = TIPOS.has(t) ? t : "string"; continue; }
    if (k === "properties" && v && typeof v === "object") { out.properties = Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([n, p]) => [n, esquemaJson(p)])); continue; }
    out[k] = k === "items" || k === "anyOf" || k === "oneOf" || k === "allOf" ? esquemaJson(v) : v;
  }
  return out;
}

/** As ferramentas no formato OpenAI (`tools` do /v1/chat/completions). Sem parâmetros = objeto vazio. */
export function ferramentasOpenAI(decls: readonly DeclaracaoFerramenta[]): { type: "function"; function: { name: string; description: string; parameters: unknown } }[] {
  return decls.map((d) => ({
    type: "function" as const,
    function: { name: d.name, description: d.description ?? "", parameters: d.parameters ? esquemaJson(d.parameters) : { type: "object", properties: {} } },
  }));
}

/** As chamadas de ferramenta de uma resposta (`choices[0].message`). Argumento que não parseia vira `{}`. */
export function chamadasDaResposta(message: unknown): ChamadaFerramenta[] {
  const calls = (message as any)?.tool_calls;
  if (!Array.isArray(calls)) return [];
  return calls.flatMap((c: any): ChamadaFerramenta[] => {
    const nome = c?.function?.name;
    if (typeof nome !== "string" || !nome) return [];
    const bruto = c.function.arguments;
    let args: Record<string, unknown> = {};
    if (bruto && typeof bruto === "object") args = bruto as Record<string, unknown>;
    else if (typeof bruto === "string" && bruto.trim()) { try { const v = JSON.parse(bruto); if (v && typeof v === "object" && !Array.isArray(v)) args = v; } catch { /* argumento quebrado: chama sem args */ } }
    return [{ nome, args }];
  });
}
