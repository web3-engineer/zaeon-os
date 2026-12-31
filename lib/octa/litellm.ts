/**
 * lib/octa/litellm.ts — P2 do Pack Octa (§3 + lacunas §9.4/§9.7). Virtual keys do LiteLLM por
 * usuário/sessão, com budget e TTL. A chave real do provedor (Anthropic/Vertex) mora SÓ no gateway;
 * o Octa só manipula a virtual key, e o modelo nunca vê nenhuma das duas.
 *
 * Usa o MESMO gateway da infra (docker-compose.beta.yml, perfil "gateway"): GATEWAY_URL + GATEWAY_MASTER_KEY.
 * Sem eles → `octaGatewayConfigurado() === false` e tudo recusa limpo (portão do dono: subir o gateway).
 * O modelo é o REAL que o app usa (lib/llm/modelos): o grupo do Claude no gateway. O Google saiu (dez/2026).
 * Endpoints do proxy LiteLLM: POST /key/generate, POST /key/delete, GET /key/info.
 */
import { ehModeloLocal, ehNomeClaude, grupoDoDegrau } from "@/lib/llm/modelos";
export type VirtualKey = { key: string; userId: string; sessionId: string; maxBudget: number; expiraEm?: string };
export type GatewayErro = { ok: false; code: "gateway_off" | "budget_exceeded" | "gateway_error"; error: string };

type Fetch = typeof fetch;

export function gatewayCfg(env: NodeJS.ProcessEnv = process.env) {
  return { url: (env.GATEWAY_URL ?? "").replace(/\/$/, ""), master: env.GATEWAY_MASTER_KEY ?? "" };
}
const cfg = gatewayCfg;

export function octaGatewayConfigurado(env: NodeJS.ProcessEnv = process.env): boolean {
  const c = gatewayCfg(env);
  return !!(c.url && c.master);
}

/**
 * O modelo REAL em uso no app (o mesmo do chat), pelo nome do grupo no gateway: "padrao" = Claude Sonnet,
 * "forte" = Claude Opus. OCTA_MODELO_PADRAO / OCTA_MODELO_FORTE trocam sem deploy (só nomes `claude-*`/`zaeon-local-*`).
 */
export function modeloReal(tier: "padrao" | "forte", env: NodeJS.ProcessEnv = process.env): string {
  const pedido = (tier === "forte" ? env.OCTA_MODELO_FORTE : env.OCTA_MODELO_PADRAO)?.trim();
  if (pedido && (ehNomeClaude(pedido) || ehModeloLocal(pedido))) return pedido;
  return grupoDoDegrau(tier === "forte" ? "profundo" : "padrao", env);
}

/**
 * Campos de amostragem para o corpo do pedido: o Claude RECUSA `temperature` fora do padrão (400), então para
 * ele não vai nada; para o modelo local vai a temperatura pedida.
 */
export const amostragemPara = (modelo: string, temperature: number): { temperature?: number } =>
  ehNomeClaude(modelo) ? {} : { temperature };

/** Emite uma virtual key com teto de gasto (USD) e duração (ex.: "8h", "1d"). */
export async function emitirVirtualKey(
  p: { userId: string; sessionId: string; maxBudgetUsd: number; duracao?: string; modelos?: string[] },
  f: Fetch = fetch,
  env = process.env,
): Promise<{ ok: true; vk: VirtualKey } | GatewayErro> {
  if (!octaGatewayConfigurado(env)) return { ok: false, code: "gateway_off", error: "LiteLLM não configurado" };
  const { url, master } = cfg(env);
  try {
    const r = await f(`${url}/key/generate`, {
      method: "POST",
      headers: { authorization: `Bearer ${master}`, "content-type": "application/json" },
      body: JSON.stringify({
        user_id: p.userId,
        max_budget: p.maxBudgetUsd,
        duration: p.duracao ?? "8h",
        models: p.modelos,
        metadata: { octa_session: p.sessionId },
      }),
    });
    if (!r.ok) return { ok: false, code: "gateway_error", error: `LiteLLM /key/generate ${r.status}` };
    const j: any = await r.json();
    return { ok: true, vk: { key: j.key, userId: p.userId, sessionId: p.sessionId, maxBudget: p.maxBudgetUsd, expiraEm: j.expires ?? undefined } };
  } catch (e: any) {
    return { ok: false, code: "gateway_error", error: String(e?.message ?? e) };
  }
}

export async function revogarVirtualKey(key: string, f: Fetch = fetch, env = process.env): Promise<boolean> {
  if (!octaGatewayConfigurado(env)) return false;
  const { url, master } = cfg(env);
  const r = await f(`${url}/key/delete`, {
    method: "POST",
    headers: { authorization: `Bearer ${master}`, "content-type": "application/json" },
    body: JSON.stringify({ keys: [key] }),
  }).catch(() => null);
  return !!r?.ok;
}

/**
 * Traduz a resposta de uma chamada de modelo via gateway: LiteLLM responde 400/429 com
 * "Budget has been exceeded" quando a virtual key estoura → recusa explícita (nunca re-tenta com outra chave).
 */
export async function classificarRespostaGateway(r: Response): Promise<{ ok: true } | GatewayErro> {
  if (r.ok) return { ok: true };
  const txt = await r.text().catch(() => "");
  if ((r.status === 400 || r.status === 429) && /budget/i.test(txt) && /exceed/i.test(txt)) {
    return { ok: false, code: "budget_exceeded", error: "orçamento da sessão esgotado" };
  }
  return { ok: false, code: "gateway_error", error: `gateway ${r.status}` };
}
