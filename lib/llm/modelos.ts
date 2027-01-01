/**
 * lib/llm/modelos.ts — os ÚNICOS modelos de texto da Zaeon (decisão do dono, dez/2026). PURO + env.
 *
 * Dois destinos, os dois atrás do gateway LiteLLM da VPS (infra/litellm.config.yaml):
 *   · LOCAIS, no nosso servidor (Contabo, CPU): grupos `zaeon-local-*`. O antigo pool grátis (`zaeon-pool-*`)
 *     também aponta para eles no gateway — continua "grátis, nunca vira crédito do negócio".
 *   · CLAUDE (Anthropic), em três degraus:
 *       rapido   → `claude-haiku`   fases curtas em que alguém espera (ação, plano, classificar, site)
 *       padrao   → `claude-sonnet`  a resposta do chat e o grosso do produto
 *       profundo → `claude-opus`    gerar estudo, trabalho longo, fases pesadas de quem paga
 *
 * Google (Vertex/Gemini), Hugging Face, Groq, Cerebras, Cloudflare, OpenRouter e OpenAI saíram. O código ainda
 * carrega nomes antigos em muitas chamadas (`gemini-2.5-flash`, `zaeon-flash`, `zaeon-hf-pro`…): em vez de caçar
 * cada uma, `grupoDoModelo` traduz o nome pedido para o degrau do Claude — o envelope é o único funil.
 *
 * Trocar o modelo de um degrau sem deploy: CLAUDE_MODELO_RAPIDO / CLAUDE_MODELO_PADRAO / CLAUDE_MODELO_PROFUNDO
 * (o valor é um `model_name` do gateway).
 */
type Env = Record<string, string | undefined>;

export type Degrau = "rapido" | "padrao" | "profundo";

/** `model_name` de cada degrau no gateway. */
export const GRUPO_CLAUDE: Readonly<Record<Degrau, string>> = { rapido: "claude-haiku", padrao: "claude-sonnet", profundo: "claude-opus" };
const ENV_DO_DEGRAU: Readonly<Record<Degrau, string>> = { rapido: "CLAUDE_MODELO_RAPIDO", padrao: "CLAUDE_MODELO_PADRAO", profundo: "CLAUDE_MODELO_PROFUNDO" };

export const MODELO_RAPIDO = GRUPO_CLAUDE.rapido;
export const MODELO_PADRAO = GRUPO_CLAUDE.padrao;
export const MODELO_PROFUNDO = GRUPO_CLAUDE.profundo;
/** Todos os grupos do Claude que o app pede (allowlist das virtual keys: scripts/gateway-keys.mjs). */
export const GRUPOS_CLAUDE: readonly string[] = [GRUPO_CLAUDE.rapido, GRUPO_CLAUDE.padrao, GRUPO_CLAUDE.profundo];

/**
 * TUDO LOCAL: com LLM_SO_LOCAL=1 nenhum pedido de texto sai para o Claude. Todo degrau (e todo nome do Claude pedido
 * direto) vira o modelo do nosso servidor: LLM_SO_LOCAL_MODELO, ou `zaeon-local-lfm2`. É para instalação própria e
 * para quem não pode mandar dado para fora; o preço é o da CPU: respostas mais lentas e mais fracas, e anexo
 * (imagem, PDF) não é lido, porque só o Claude lê anexo.
 */
export const MODELO_SO_LOCAL_PADRAO = "zaeon-local-lfm2";
export function soLocalLigado(env: Env = process.env): boolean {
  return /^(1|on|true|sim|yes)$/i.test(env.LLM_SO_LOCAL?.trim() ?? "");
}
export function modeloSoLocal(env: Env = process.env): string {
  const m = env.LLM_SO_LOCAL_MODELO?.trim();
  return m && ehModeloLocal(m) ? m : MODELO_SO_LOCAL_PADRAO;
}

/** Grupo do gateway de um degrau, com o override de env aplicado. */
export function grupoDoDegrau(degrau: Degrau, env: Env = process.env): string {
  if (soLocalLigado(env)) return modeloSoLocal(env);
  return env[ENV_DO_DEGRAU[degrau]]?.trim() || GRUPO_CLAUDE[degrau];
}

/** Modelo do nosso servidor (`zaeon-local-*`). */
export const ehModeloLocal = (model: string | null | undefined): boolean => /^zaeon-local-/.test(String(model ?? ""));
/** Grupo do antigo pool (`zaeon-pool-*`) — no gateway, hoje, é o modelo local. */
export const ehModeloPool = (model: string | null | undefined): boolean => /^zaeon-pool-/.test(String(model ?? ""));
/** Já é um nome do Claude no gateway (`claude-*`, `zaeon-claude`)? Passa como veio. */
export const ehNomeClaude = (model: string | null | undefined): boolean => /^(claude-|zaeon-claude$|anthropic\/)/.test(String(model ?? ""));

/**
 * De que degrau é um nome de modelo QUALQUER (inclusive os antigos)?
 *   "…flash-lite", "…haiku", "zaeon-reserva-google"          → rapido
 *   "…-pro", "zaeon-pro", "zaeon-hf-pro", "…opus"                 → profundo
 *   o resto ("gemini-2.5-flash", "zaeon-flash", "gpt-oss-120b", vazio) → padrao
 */
export function degrauDoModelo(modelo: string | null | undefined, _env: Env = process.env): Degrau {
  const m = String(modelo ?? "").trim().toLowerCase();
  if (!m) return "padrao";
  if (/haiku|flash-lite|reserva-google/.test(m)) return "rapido";
  if (/opus/.test(m) || /(^|[-/])pro($|-)/.test(m)) return "profundo";
  return "padrao";
}

/**
 * O nome que vai para o gateway. Local e pool passam como vieram (quem pediu o local quer o local); nome do
 * Claude também; qualquer outro (os antigos do Google/HF) vira o degrau equivalente do Claude.
 */
export function grupoDoModelo(modelo: string | null | undefined, env: Env = process.env): string {
  const m = String(modelo ?? "").trim();
  if (ehModeloLocal(m) || ehModeloPool(m)) return m;
  if (m === GRUPO_CLAUDE.rapido || m === GRUPO_CLAUDE.padrao || m === GRUPO_CLAUDE.profundo) return grupoDoDegrau(degrauDoModelo(m, env), env);
  if (ehNomeClaude(m)) return soLocalLigado(env) ? modeloSoLocal(env) : m;
  return grupoDoDegrau(degrauDoModelo(m, env), env);
}

/** Key que enxerga os grupos zaeon-local-* no gateway: GATEWAY_KEY_LOCAL > GATEWAY_MASTER_KEY. */
export function chaveLocal(env: Env = process.env): string | null {
  return env.GATEWAY_KEY_LOCAL?.trim() || env.GATEWAY_MASTER_KEY?.trim() || null;
}

/** Nome para a tela de um modelo do Claude ("claude-sonnet-5-5" → "Claude Sonnet"). null = não é Claude. */
export function nomeClaude(model: string | null | undefined): string | null {
  const m = /(opus|sonnet|haiku)/.exec(String(model ?? "").toLowerCase());
  if (!m || !/claude/.test(String(model ?? "").toLowerCase())) return null;
  return `Claude ${m[1][0].toUpperCase()}${m[1].slice(1)}`;
}
