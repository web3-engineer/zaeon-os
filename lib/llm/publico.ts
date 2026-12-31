/**
 * lib/llm/publico.ts — texto gerado a partir de conteúdo 100% PÚBLICO vai pelo POOL GRÁTIS (lib/llm/pool).
 *
 * Só entra aqui o que não tem nada do aluno: metadados de artigo (título, autores, abstract) e afins.
 * Usado por: resumo leve de artigo (/api/ai/summarize-lite) e "cruzar" dois artigos pelos metadados (/api/ai/relate).
 *
 * Caminho (dez/2026): o Claude rápido (haiku). A pessoa clicou e está ESPERANDO o resumo — o modelo local (CPU,
 * ~15 tokens/s) levaria 20–40 s no que o haiku entrega em 1–2 s, por centavos.
 * `POOL_PUBLICO=local` volta a tentar primeiro o grupo `zaeon-pool-lite` (hoje o modelo LOCAL do nosso servidor,
 * grátis), com o Claude rápido atrás — para quando o servidor ganhar GPU.
 */
import { gerar, type Deps } from "@/lib/llm/envelope";
import { MODELO_POOL } from "@/lib/llm/pool";
import { gatewayLigado } from "@/lib/llm/usage";
import { MODELO_RAPIDO } from "@/lib/llm/modelos";
import type { Surface } from "@/lib/llm/ledger";

type Env = Record<string, string | undefined>;

/** O agente que assina estas chamadas no ledger (e cuja key tem o pool na allowlist: scripts/gateway-keys.mjs --pool aura). */
export const AGENTE_POOL = "aura";

/** Tentar o modelo LOCAL antes do Claude rápido? Só a pedido (POOL_PUBLICO=local) — ver o cabeçalho. */
export function poolPublicoLigado(env: Env = process.env): boolean {
  return /^local$/i.test(env.POOL_PUBLICO?.trim() ?? "") && gatewayLigado(env);
}

export async function gerarTextoPublico(
  o: { system: string; prompt: string; temperature?: number; surface: Surface; phase: string; userId?: string | null },
  deps: Deps = {},
): Promise<{ texto: string; alvo?: string }> {
  const env = deps.env ?? process.env;
  const ctx = { agentKey: AGENTE_POOL, surface: o.surface, phase: o.phase, userId: o.userId ?? null };
  const base = { system: o.system, user: o.prompt, temperature: o.temperature ?? 0.5, ctx };
  if (poolPublicoLigado(env)) {
    try {
      const r = await gerar({ ...base, model: MODELO_POOL, timeoutMs: 45_000 }, deps);
      if (r.texto.trim()) return { texto: r.texto, alvo: r.alvo };
    } catch (e: any) {
      console.warn(`[pool-publico] ${o.phase}: modelo local indisponível — Claude rápido (${String(e?.message ?? e).slice(0, 120)})`);
    }
  }
  const r = await gerar({ ...base, model: MODELO_RAPIDO }, deps);
  return { texto: r.texto, alvo: r.alvo };
}
