/**
 * lib/cyber/ia/motor.ts — o HARNESS DO CYBERESPAÇO (só servidor). Os agentes que moram no hiperespaço (a Zaeon do
 * holograma, o Droid…) conversam aqui, SEPARADOS do harness do laboratório (lib/llm/envelope + personas + ferramentas):
 * a capacidade de conversa no cyberespaço é OUTRA — falas curtas de personagem, uma pergunta por vez, resposta em
 * segundos. Por isso este motor é COPIADO do laboratório (o transporte pelo gateway, o prazo, a extração do texto),
 * não importado dele, e tem limites próprios: modelo leve, saída curta, prazo curto, sempre JSON.
 *  - Modelo (dez/2026 — só Claude e modelos locais): CYBER_IA_MODEL (padrão `claude-haiku`, o mais rápido); se o
 *    gateway não o conhecer, cai pro CYBER_IA_MODEL_RESERVA (`claude-sonnet`) na mesma chamada. Os dois são grupos
 *    do gateway LiteLLM da VPS (GATEWAY_URL). Nome que não é do Claude nem local (env antiga com "gemini-…") é
 *    ignorado: vale o padrão.
 *  - Custo: vai pro ledger da plataforma (lib/llm/ledger — a contabilidade é uma só) com agentKey "cyber:<agente>",
 *    pra aparecer separado do laboratório.
 *  - A MEMÓRIA também é uma só no banco, mas em gavetas próprias (User.cyberPerfil): ninguém mistura.
 */
import { registrarTokens } from "@/lib/llm/ledger";
import { usageDoOpenAI, chaveDoAgente, USAGE_VAZIO, type Usage } from "@/lib/llm/usage";

/** só grupos do gateway que existem hoje: Claude ou modelo local */
const modeloValido = (m: string | undefined, padrao: string): string => (m && /^(claude-|zaeon-claude$|zaeon-local-)/.test(m.trim()) ? m.trim() : padrao);

export const CYBER_IA = {
  modelo: modeloValido(process.env.CYBER_IA_MODEL, "claude-haiku"),
  reserva: modeloValido(process.env.CYBER_IA_MODEL_RESERVA, "claude-sonnet"),
  /** a fala de um personagem é curta: pouco texto de saída e resposta rápida */
  maxSaida: 450,
  /** o que vai no pedido: no Claude o teto INCLUI o pensamento, então é maior que a fala */
  tetoTokens: 2048,
  timeoutMs: Number(process.env.CYBER_IA_TIMEOUT_MS || 8000),
  /** só vale para modelo local — o Claude recusa temperatura fora do padrão */
  temperatura: 0.6,
} as const;

export type PedidoIa = { system: string; user: string; agente: string; userId?: string | null; temperatura?: number };
export type RespostaIa = { texto: string; usage: Usage; modelo: string; ms: number };
/** o transporte (injetável nos testes) */
export type TransporteIa = (p: PedidoIa, modelo: string) => Promise<{ texto: string; usage: Usage }>;

const SO_JSON = "Responda SOMENTE com um objeto JSON válido — nenhum texto antes ou depois, sem cercas de código.";
/** PURO: o corpo do pedido ao gateway (formato OpenAI). Claude: sem temperatura, esforço baixo, JSON por instrução. */
export function corpoCyber(p: PedidoIa, modelo: string, o: { semEsforco?: boolean } = {}): Record<string, unknown> {
  const local = /^zaeon-local-/.test(modelo);
  return {
    model: modelo,
    messages: [{ role: "system", content: local ? p.system : `${p.system}\n\n${SO_JSON}` }, { role: "user", content: p.user }],
    ...(local
      ? { temperature: p.temperatura ?? CYBER_IA.temperatura, max_tokens: CYBER_IA.maxSaida, response_format: { type: "json_object" } }
      : { max_tokens: CYBER_IA.tetoTokens, ...(o.semEsforco ? {} : { reasoning_effort: "low" }) }),
  };
}

/** o gateway da VPS (LiteLLM) — copiado do laboratório: a key do agente primeiro, a mestra se ela não enxergar o modelo */
const gateway: TransporteIa = async (p, modelo) => {
  const url = process.env.GATEWAY_URL?.trim();
  const chaves = [...new Set([chaveDoAgente("cyber"), process.env.GATEWAY_MASTER_KEY?.trim()].filter((k): k is string => Boolean(k)))];
  if (!url || !chaves.length) throw new Error("cyber-ia: gateway não configurado (GATEWAY_URL)");
  const pedir = async (key: string, semEsforco: boolean) => {
    const r = await fetch(`${url.replace(/\/+$/, "")}/v1/chat/completions`, {
      method: "POST", cache: "no-store",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify(corpoCyber(p, modelo, { semEsforco })),
      signal: AbortSignal.timeout(CYBER_IA.timeoutMs),
    });
    const bruto = await r.text();
    if (!r.ok) throw Object.assign(new Error(`cyber-ia: gateway HTTP ${r.status}: ${bruto.slice(0, 200)}`), { status: r.status, corpo: bruto });
    const b = JSON.parse(bruto);
    return { texto: String(b?.choices?.[0]?.message?.content ?? "").trim(), usage: usageDoOpenAI(b?.usage) };
  };
  let ultimo: unknown;
  for (const key of chaves) {
    try { return await pedir(key, false); }
    catch (e: any) {
      ultimo = e;
      if (e?.status === 400 && /reasoning_effort|thinking|effort/i.test(String(e?.corpo ?? ""))) return pedir(key, true);   // gateway que não conhece o campo
      if (!/key_model_access_denied|not allowed to access model/i.test(String(e?.corpo ?? ""))) throw e;                 // só troca de key se esta não enxerga o modelo
    }
  }
  throw ultimo;
};

/** o modelo pedido não existe no gateway? (aí tenta o de reserva) */
const modeloIndisponivel = (e: unknown) => /not found|404|is not supported|does not have access|NOT_FOUND|invalid model name|no deployments available/i.test(String((e as Error)?.message ?? e));

const alvoDo = (modelo: string) => (/^zaeon-local-/.test(modelo) ? ("contabo" as const) : ("anthropic" as const));

/** uma fala de agente do cyberespaço, em JSON (já parseado). Erro/timeout/JSON inválido → lança (quem chama tem reserva) */
export async function falarJson<T>(p: PedidoIa, deps: { transporte?: TransporteIa; registrar?: typeof registrarTokens; agora?: () => number } = {}): Promise<T> {
  const t = deps.transporte ?? gateway, registrar = deps.registrar ?? registrarTokens, agora = deps.agora ?? Date.now;
  const ini = agora(), ctx = { agentKey: `cyber:${p.agente}`, surface: "outro" as const, userId: p.userId ?? null, phase: "cyberespaco" };
  let modelo: string = CYBER_IA.modelo, r: { texto: string; usage: Usage };
  try { r = await t(p, modelo); }
  catch (e) {
    if (!modeloIndisponivel(e) || CYBER_IA.reserva === modelo) { void registrar({ ...ctx, model: modelo, provedor: "litellm", rota: "gateway", usage: USAGE_VAZIO, ms: agora() - ini, ok: false, erro: "outro", alvo: alvoDo(modelo), jsonValido: null }).catch(() => undefined); throw e; }
    modelo = CYBER_IA.reserva; r = await t(p, modelo);
  }
  const semCerca = r.texto.replace(/```(?:json)?/gi, "").replace(/```/g, "").trim();
  // sem response_format no Claude: se vier frase em volta, fica só o objeto
  const a = semCerca.indexOf("{"), z = semCerca.lastIndexOf("}");
  const limpo = a > 0 && z > a ? semCerca.slice(a, z + 1) : semCerca;
  let valor: T, ok = true;
  try { valor = JSON.parse(limpo) as T; } catch { ok = false; valor = undefined as T; }
  void registrar({ ...ctx, model: modelo, provedor: "litellm", rota: "gateway", usage: r.usage, ms: agora() - ini, ok: true, erro: null, alvo: alvoDo(modelo), jsonValido: ok }).catch(() => undefined);
  if (!ok) throw new Error(`cyber-ia: JSON inválido: ${limpo.slice(0, 120)}`);
  return valor;
}
