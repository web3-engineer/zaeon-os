/**
 * lib/scholar/llm.ts — utilitários de LLM da pesquisa (chamava-se gemini.ts até dez/2026; nada aqui fala com o
 * Google) — `llmJson` é um wrapper fino do envelope (lib/llm/envelope), que só conhece o
 * Claude e os modelos locais. Saíram `makeVertex`, `getGeminiModel` e `getGeminiChatModel` (SDK do Vertex).
 */
import { MODELO_PADRAO } from "@/lib/llm/modelos";

// Modelo da síntese da pesquisa: o Claude padrão; SCHOLAR_MODEL troca sem deploy (SCHOLAR_GEMINI_MODEL = nome antigo
// da mesma variável — um valor "gemini-*" que sobrou no ambiente é traduzido para o degrau do Claude pelo envelope).
const HEAVY_MODEL = process.env.SCHOLAR_MODEL || process.env.SCHOLAR_GEMINI_MODEL || MODELO_PADRAO;

/** Junta o texto das partes reais da resposta (ignora partes "thought", se houver).
 *  Mais robusto que pegar só parts[0]. */
export function extractText(result: any): string {
  const parts = result?.response?.candidates?.[0]?.content?.parts ?? [];
  return parts
    .filter((p: any) => p && !p.thought)
    .map((p: any) => (typeof p.text === "string" ? p.text : ""))
    .join("")
    .trim();
}

// Timeout p/ as chamadas ao modelo: sem isso, uma chamada que pendura (rede/credencial/
// modelo lento) trava a pesquisa inteira (ex.: planning preso em ~13%). Com timeout, quem
// chama (planQuery) cai no fallback e a pesquisa SEGUE.
const PRAZO_PADRAO_MS = Number(process.env.SCHOLAR_TIMEOUT_MS || process.env.SCHOLAR_GEMINI_TIMEOUT_MS || 30000);
export function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error(`${label} timeout (${ms}ms)`)), ms)),
  ]);
}

/**
 * Wrapper FINO do envelope (lib/llm/envelope.ts, contrato C5) — assinatura intacta para os ~30 call sites.
 * Modelo HEAVY_MODEL, mesmo timeout e os mesmos erros diagnósticos; cada chamada grava usage no TokenLedger
 * (best-effort). `ctx` é opcional. A temperatura só vale em modelo local (o Claude a recusa; o envelope a tira).
 */
export async function llmJson<T>(systemInstruction: string, userPrompt: string, opts?: { temperature?: number; model?: string; timeoutMs?: number; ctx?: import("@/lib/llm/ledger").LedgerCtx; pensar?: import("@/lib/llm/pensar").NivelPensar }): Promise<T> {
  const { gerarJson } = await import("@/lib/llm/envelope");
  return gerarJson<T>({
    system: systemInstruction, user: userPrompt, json: true, pensar: opts?.pensar,
    model: opts?.model || HEAVY_MODEL, temperature: opts?.temperature ?? 0.2, timeoutMs: opts?.timeoutMs ?? PRAZO_PADRAO_MS,
    ctx: opts?.ctx ?? { agentKey: "aura", surface: "pesquisa" },
  });
}
