/**
 * llmTexto — geração de texto simples, no Claude padrão, pelo gateway da casa.
 *
 * Ponto único para as chamadas de texto "leves" das rotas antigas (resumo, aula, correção…). Troca de modelo =
 * CLAUDE_MODELO_PADRAO (ver lib/llm/modelos.ts). Chamava-se `geminiText` até dez/2026.
 *
 * É um wrapper FINO do envelope (lib/llm/envelope.ts, C5): mesma assinatura,
 * mesmos defaults (temperatura 0.5, timeout 45s, histórico + prompt), e cada chamada grava usage no
 * TokenLedger (best-effort). `ctx` é opcional — default {agentKey:"sistema", surface:"outro"}.
 */
import { MODELO_PADRAO } from "@/lib/llm/modelos";
import type { LedgerCtx } from "@/lib/llm/ledger";

export async function llmTexto(opts: {
  prompt: string;
  system?: string;
  temperature?: number;
  model?: string;
  /** Histórico da conversa (memória entre turnos). Itens {role:'user'|'model', parts:[{text}]}. */
  history?: { role: string; parts: { text: string }[] }[];
  /** Tempo máximo (ms) antes de desistir — evita pendurar a função até o 504 do Vercel. */
  timeoutMs?: number;
  /** Força saída em JSON puro (responseMimeType). Use em rotas que parseiam JSON. */
  json?: boolean;
  /** Contexto do TokenLedger (C5). */
  ctx?: LedgerCtx;
}): Promise<string> {
  const { gerar } = await import("@/lib/llm/envelope");
  const messages = (opts.history ?? [])
    .map((h) => ({ role: (h.role === "model" ? "model" : "user") as "user" | "model", text: (h.parts ?? []).map((p) => p?.text ?? "").join("") }))
    .filter((m) => m.text);
  const r = await gerar({
    system: opts.system, messages, user: opts.prompt, json: !!opts.json, rota: "principal",
    model: opts.model || MODELO_PADRAO, temperature: opts.temperature ?? 0.5, timeoutMs: opts.timeoutMs ?? 45_000,
    ctx: opts.ctx ?? { agentKey: "sistema", surface: "outro" },
  });
  return r.texto;
}
