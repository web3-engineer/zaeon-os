/** lib/reuniao/json.ts — tira um objeto JSON de uma resposta de modelo (PURO; nunca lança). */
export function extrairJson(texto: unknown): unknown {
  if (texto && typeof texto === "object") return texto;
  if (typeof texto !== "string") return null;
  const s = texto.trim();
  try { return JSON.parse(s); } catch { /* segue */ }
  const i = s.indexOf("{"), f = s.lastIndexOf("}");
  if (i < 0 || f <= i) return null;
  try { return JSON.parse(s.slice(i, f + 1)); } catch { return null; }
}

export const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
export const str = (v: unknown, max = 2000): string => (typeof v === "string" ? v.trim().slice(0, max) : "");
