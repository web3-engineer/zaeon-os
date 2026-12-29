/**
 * lib/llm/pool.ts — o pool GRÁTIS atrás do gateway (PR-G3, Fatia 7). PURO + env.
 *
 * Quem pede `model: MODELO_POOL` cai no grupo `zaeon-pool-lite` do LiteLLM (infra/litellm.config.yaml).
 * DEZ/2026: o grupo deixou de ser Gemini grátis → Cerebras → Cloudflare/Groq e passou a ser o NOSSO modelo local
 * (LFM2 na Contabo), com o Claude rápido atrás. Os tipos e tetos dos provedores antigos ficam aqui só para ler as
 * linhas antigas do ledger no painel (lib/metrics/pool); nada novo é gravado com eles.
 *
 * Só conteúdo PÚBLICO da web passa aqui (§8.10) — quem decide é `rotaDaChore()` (lib/chore/store.ts).
 */

/** Provedor UPSTREAM que serviu a chamada. */
/** Hoje só dois servem: "anthropic" (Claude) e "contabo" (nosso servidor). Os demais são de linhas antigas do ledger. */
export type Alvo = "vertex" | "gemini-free" | "cloudflare" | "groq" | "cerebras" | "glm" | "contabo" | "huggingface" | "anthropic";
/** Provedores GRÁTIS DE TERCEIROS (com teto diário). A Contabo é nossa: grátis, sem teto de terceiro → fora.
 *  "huggingface" = a reserva PAGA do chat (lib/llm/reservaHf), também fora do pool. */
export type AlvoPool = Exclude<Alvo, "vertex" | "contabo" | "huggingface" | "anthropic">;

/** Grupo do LiteLLM. Desde dez/2026 é o modelo LOCAL; a queda (claude-haiku) mora no config, não aqui. */
export const MODELO_POOL = "zaeon-pool-lite";
/** Os grupos do pool — o que `scripts/gateway-keys.mjs --pool` põe na allowlist da key (lá, junto com a queda). */
export const GRUPOS_POOL = ["zaeon-pool-lite"] as const;

/** O model pedido é do pool? (prefixo `zaeon-pool-`) — o envelope usa para NUNCA cair no Vertex. */
export { ehModeloPool, ehModeloLocal } from "@/lib/llm/modelos";


/**
 * Tetos do free tier — DECLARATIVOS, para o painel (G8). Conferir no console do provedor e editar
 * aqui quando mudar; o gateway não lê isto (os limites reais são do provedor).
 */
export const TETOS_DIA: Record<AlvoPool, { unidade: string; teto: number; renova: "dia" | "min" }> = {
  "gemini-free": { unidade: "req", teto: 1000, renova: "dia" },        // AI Studio free, Flash-Lite — conferir no console do provedor
  cloudflare:    { unidade: "neurons", teto: 10_000, renova: "dia" },   // Workers AI free — conferir no console do provedor
  groq:          { unidade: "tokens/min", teto: 8_000, renova: "min" }, // free tier (handoff §9.3) — conferir no console do provedor
  cerebras:      { unidade: "req", teto: 0, renova: "dia" },            // free tier — preencher com o limite do console da Cerebras
  glm:           { unidade: "req", teto: 0, renova: "dia" },            // off por padrão (§5.2) — conferir no console do provedor
};

const ALVOS: readonly Alvo[] = ["vertex", "gemini-free", "cloudflare", "groq", "cerebras", "glm", "contabo", "huggingface", "anthropic"];

/**
 * De onde veio a resposta. O header `x-litellm-model-id` é o `model_info.id` do deployment no
 * config (setado = o próprio nome do alvo) e vence; sem ele, pelo `model` do corpo.
 *   "claude-…" → anthropic · "zaeon-local-…"/"zaeon-pool-…" → contabo. Os demais formatos (gemini, @cf, gpt-oss, glm…)
 *   são de linhas ANTIGAS do ledger e continuam reconhecidos para o painel não mudar o passado.
 */
export function alvoDe(modelString: string | null | undefined, headerModelId?: string | null): Alvo {
  const h = String(headerModelId ?? "").trim().toLowerCase();
  if ((ALVOS as readonly string[]).includes(h)) return h as Alvo;
  if (h.startsWith("contabo-")) return "contabo"; // model_info.id dos zaeon-local-* (litellm.config.yaml)
  if (h.startsWith("hf-")) return "huggingface"; // model_info.id dos zaeon-hf-* (linhas antigas)
  if (h.startsWith("anthropic-")) return "anthropic"; // model_info.id dos claude-* (litellm.config.yaml)
  const m = String(modelString ?? "").trim().toLowerCase();
  // o pool hoje é o modelo local no gateway: grupo zaeon-pool-* pedido e ainda sem resposta = contabo
  if (m.startsWith("zaeon-local-") || m.startsWith("litellm_proxy/") || m.startsWith("zaeon-pool-")) return "contabo";
  if (m.startsWith("claude") || m.startsWith("anthropic/") || m === "zaeon-claude") return "anthropic";
  if (m.startsWith("zaeon-hf-")) return "huggingface";
  if (m.startsWith("vertex_ai/") || /^gemini-/.test(m)) {
    // nomes do Google: só em linhas ANTIGAS (o flash-lite solto era o pool grátis do AI Studio)
    return !m.startsWith("vertex_ai/") && /^gemini-[\d.]+-flash-lite(?:-|$)/.test(m) ? "gemini-free" : "vertex";
  }
  const base = m.replace(/^(?:gemini|groq|cloudflare|openai|vertex_ai)\//, "");
  if (m.startsWith("gemini/") || /^gemini-[\d.]+-flash-lite(?:-|$)/.test(base)) return "gemini-free";
  if (m.includes("@cf/") || m.startsWith("cloudflare/")) return "cloudflare";
  if (m.startsWith("cerebras/")) return "cerebras";
  if (m.startsWith("groq/") || /(?:^|\/)gpt-oss-|(?:^|\/)llama-/.test(base)) return "groq";
  if (/(?:^|\/)glm-/.test(base)) return "glm";
  // Não reconhecido: hoje só o Claude e o nosso servidor respondem. Conta como o PAGO (anthropic) — nunca esconde custo.
  return "anthropic";
}

type Env = Record<string, string | undefined>;

/** Provedores grátis de terceiros com chave no ambiente. Desde dez/2026 não há nenhum: o pool é o modelo local
 *  (com o Claude rápido atrás), então a lista é sempre vazia — fica a função porque o painel e o /api/health a leem. */
export function poolConfigurado(_env: Env = process.env): AlvoPool[] {
  return [];
}
