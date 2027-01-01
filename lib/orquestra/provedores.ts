/**
 * lib/orquestra/provedores.ts — os MODELOS que a orquestra usa: o CLAUDE, pelo gateway da casa (LiteLLM, OpenAI-compatível).
 *
 * Os laboratórios de fora (DeepSeek, Moonshot/Kimi, Alibaba/Tongyi/Qwen, Hugging Face, OpenRouter, DashScope) saíram:
 * a Zaeon roda só com os modelos do servidor e o Claude (dez/2026). Os motores continuam os mesmos em desenho
 * (agente profundo e enxame, lib/orquestra/motores) — muda QUEM pensa: Opus, Sonnet e Haiku.
 *
 * Por que não o envelope (lib/llm/envelope): os motores daqui precisam de um laço LONGO de function-calling com
 * prazo de relógio da TAREFA, e de três regras próprias (docs/ORQUESTRA.md §diagnóstico):
 *  1. CANCELAMENTO REAL — o fetch recebe o AbortSignal do prazo da tarefa;
 *  2. 429/5xx tentam DE NOVO no mesmo modelo (Retry-After ou backoff exponencial com jitter), e nunca dormem além
 *     do prazo. Trocar de modelo é decisão do roteador, não do cliente. A "rota" seguinte é a MESMA chamada com a
 *     próxima key do gateway (a do agente → a mestra), para a key que ainda não enxerga o grupo do Claude;
 *  3. cada chamada vai pro TokenLedger com o id da tarefa.
 *
 * As regras do CLAUDE neste cliente (as mesmas do envelope):
 *  - `max_tokens` sempre (inclui o pensamento: por isso a folga); sem `temperature`; JSON pedido no system, sem
 *    `response_format`;
 *  - o Claude pensa sempre; o que se regula é o ESFORÇO (`reasoning_effort`, ORQ_ESFORCO, padrão medium);
 *  - os BLOCOS DE PENSAMENTO voltam INTACTOS na mensagem do assistente (`thinking_blocks`) e o histórico é só de
 *    acréscimo: a API confere que nada antes do bloco mudou (system, tools e mensagens). Quem edita o histórico
 *    (a compactação de lib/orquestra/react) tira TODOS os blocos — deixar todos de fora é permitido; um do meio, não.
 *    Por isso a conclusão forçada manda as MESMAS ferramentas com `tool_choice: "none"` em vez de tirá-las;
 *  - se o gateway recusar o pensamento devolvido (400), a chamada é refeita sem os blocos e avisa (`semPensamento`).
 */
import type { Usage } from "@/lib/llm/usage";
import { chaveDoAgente, gatewayLigado } from "@/lib/llm/usage";
import { grupoDoDegrau, type Degrau, soLocalLigado } from "@/lib/llm/modelos";
import type { Origem, LedgerBase } from "@/lib/orquestra/contrato";
import { esperar, ehPrazo, PrazoEsgotado, type Prazo } from "@/lib/orquestra/prazo";

type Env = Record<string, string | undefined>;

// ───────────────────────────── provedor (um só: o gateway da casa) ─────────────────────────────
export type ProvedorId = "gateway";

type Provedor = {
  base(env: Env): string;
  /** a 1ª key do gateway que a orquestra tem (a do agente "orquestra" → a padrão → a mestra) */
  chave(env: Env): string | undefined;
};

/** As keys do gateway a tentar, em ordem e sem repetir: a do agente do turno → a do agente "orquestra" → a mestra. */
export function chavesDoGateway(env: Env, agentKey?: string): string[] {
  const fila = [agentKey ? chaveDoAgente(agentKey, env) : null, chaveDoAgente("orquestra", env), env.GATEWAY_MASTER_KEY?.trim()];
  return [...new Set(fila.filter((k): k is string => Boolean(k)))];
}

export const PROVEDORES: Record<ProvedorId, Provedor> = {
  gateway: {
    base: (env) => `${(env.GATEWAY_URL ?? "").trim().replace(/\/+$/, "")}/v1`,
    chave: (env) => (gatewayLigado(env) ? chavesDoGateway(env)[0] : undefined),
  },
};

// ───────────────────────────── modelos (os três degraus do Claude) ─────────────────────────────
export type ModeloId = "claude-opus" | "claude-sonnet" | "claude-haiku";

type Rota = { provedor: ProvedorId; modelo: (env: Env) => string };
type ModeloSpec = { nome: string; familia: Origem; degrau: Degrau; rotas: Rota[] };

/** o grupo do gateway de cada modelo: ORQ_MODELO_<OPUS|SONNET|HAIKU> → o grupo do degrau (lib/llm/modelos) */
// com LLM_SO_LOCAL=1 o modelo local vence até o ORQ_MODELO_*: nada da pesquisa sai para fora
const grupo = (degrau: Degrau, envOrq: string) => (e: Env) => (soLocalLigado(e) ? grupoDoDegrau(degrau, e) : e[envOrq]?.trim() || grupoDoDegrau(degrau, e));

export const MODELOS: Record<ModeloId, ModeloSpec> = {
  "claude-opus": { nome: "Claude Opus", familia: "anthropic", degrau: "profundo", rotas: [{ provedor: "gateway", modelo: grupo("profundo", "ORQ_MODELO_OPUS") }] },
  "claude-sonnet": { nome: "Claude Sonnet", familia: "anthropic", degrau: "padrao", rotas: [{ provedor: "gateway", modelo: grupo("padrao", "ORQ_MODELO_SONNET") }] },
  "claude-haiku": { nome: "Claude Haiku", familia: "anthropic", degrau: "rapido", rotas: [{ provedor: "gateway", modelo: grupo("rapido", "ORQ_MODELO_HAIKU") }] },
};

export const ehModeloDaOrquestra = (id: unknown): id is ModeloId => typeof id === "string" && id in MODELOS;

export function rotasDisponiveis(modelo: ModeloId, env: Env): Rota[] {
  return MODELOS[modelo].rotas.filter((r) => !!PROVEDORES[r.provedor].chave(env));
}
/** Com o gateway e uma key, os três modelos existem — não há mais "chave de laboratório" por motor. */
export const modeloDisponivel = (modelo: ModeloId, env: Env): boolean => rotasDisponiveis(modelo, env).length > 0;

// ───────────────────────────── mensagens (formato OpenAI) ─────────────────────────────
export type ChamadaFerramenta = { id: string; nome: string; args: unknown; bruto: string };

export type Mensagem =
  | { role: "system" | "user"; content: string }
  | {
      role: "assistant"; content: string | null;
      tool_calls?: Array<{ id: string; type: "function"; function: { name: string; arguments: string } }>;
      /** os blocos de pensamento do Claude DESTA resposta, como o gateway devolveu — voltam intactos (ver cabeçalho) */
      thinking_blocks?: unknown[];
    }
  | { role: "tool"; tool_call_id: string; content: string };

/** PURA. As mensagens sem nenhum bloco de pensamento (histórico editado, ou o gateway recusou os blocos). */
export function semPensamento(msgs: Mensagem[]): Mensagem[] {
  return msgs.map((m) => (m.role === "assistant" && "thinking_blocks" in m ? (({ thinking_blocks: _t, ...resto }) => resto)(m) : m));
}
const temPensamento = (msgs: Mensagem[]) => msgs.some((m) => m.role === "assistant" && Array.isArray(m.thinking_blocks) && m.thinking_blocks.length > 0);

export type PedidoModelo = {
  modelo: ModeloId;
  mensagens: Mensagem[];
  ferramentas?: Array<{ name: string; description: string; parameters: Record<string, unknown> }>;
  /**
   * As ferramentas vão no pedido (o histórico tem chamadas delas, e tirá-las muda o prefixo do pensamento), mas o
   * modelo NÃO pode chamar nenhuma: `tool_choice: "none"`. É a conclusão forçada do laço.
   */
  proibirFerramentas?: boolean;
  /** ignorada pelo Claude (o gateway descarta); fica no contrato pros motores HTTP e pros testes */
  temperatura?: number;
  maxTokens?: number;
  json?: boolean;
  prazo: Prazo;
  ledger: LedgerBase & { taskId: string; phase: string };
};

export type RespostaModelo = {
  conteudo: string;
  /** o resumo do pensamento, quando o gateway devolve (só pra log; quem volta pro modelo são os blocos) */
  raciocinio?: string;
  /** os blocos de pensamento desta resposta — o laço devolve na mensagem do assistente, sem mexer */
  blocosDePensamento?: unknown[];
  /** o gateway recusou os blocos devolvidos e a chamada foi refeita sem eles: o laço para de mandá-los */
  semPensamento?: boolean;
  chamadas: ChamadaFerramenta[];
  uso: Usage;
  modelo: string;
  provedor: ProvedorId;
  ms: number;
  /** o provedor cortou por tamanho (finish_reason=length) */
  cortada: boolean;
};

export type ChamarModelo = (p: PedidoModelo) => Promise<RespostaModelo>;

export class ErroProvedor extends Error {
  constructor(readonly classe: "sem_rota" | "requisicao" | "provedor" | "auth" | "rate_limit", detalhe: string, readonly status?: number) {
    super(`[orquestra] ${classe}: ${detalhe}`);
    this.name = "ErroProvedor";
  }
}

// ───────────────────────────── retry ─────────────────────────────
const RETENTAVEL = new Set([408, 409, 425, 429, 500, 502, 503, 504, 529]);

/** Retry-After em segundos OU data HTTP → ms. Ausente/ilegível = null. */
export function lerRetryAfter(v: string | null | undefined, agora = Date.now()): number | null {
  if (!v) return null;
  const s = Number(v);
  if (Number.isFinite(s) && s >= 0) return s * 1000;
  const d = Date.parse(v);
  return Number.isFinite(d) ? Math.max(0, d - agora) : null;
}

/** backoff exponencial com jitter "cheio" (AWS): uniforme em [0, base·2^n], com teto */
export function atrasoDeRetry(tentativa: number, retryAfterMs: number | null, aleatorio: () => number = Math.random): number {
  const teto = 20_000;
  if (retryAfterMs != null) return Math.min(teto, retryAfterMs + Math.floor(aleatorio() * 250));
  return Math.min(teto, Math.floor(aleatorio() * 1000 * 2 ** tentativa) + 250);
}

// ───────────────────────────── a chamada ─────────────────────────────
export type DepsChamada = {
  env?: Env;
  fetchImpl?: typeof fetch;
  registrar?: (linha: import("@/lib/llm/ledger").LinhaLedger) => Promise<unknown> | void;
  aleatorio?: () => number;
};

const MAX_RETRIES = 2;
const TIMEOUT_CHAMADA_PADRAO = 180_000;
/** o que entra no system quando o pedido é json:true (o Claude não aceita response_format pelo gateway) */
export const INSTRUCAO_JSON = "FORMATO DA SAÍDA: responda SOMENTE com um objeto JSON válido — nenhum texto antes ou depois, sem cercas de código (```).";
/** `max_tokens` inclui o pensamento: o teto pedido pelo motor é o da RESPOSTA, e isto é a folga pra pensar */
const FOLGA_PENSAMENTO = 8_000;
const MAX_TOKENS_PADRAO = 4_000;

function lerUso(u: any): Usage {
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
  if (!u || typeof u !== "object") return { promptTokens: 0, completionTokens: 0, cachedTokens: 0, totalTokens: 0, reportado: false };
  const cached = num(u.prompt_cache_hit_tokens) || num(u.prompt_tokens_details?.cached_tokens);
  const prompt = num(u.prompt_tokens);
  const completion = num(u.completion_tokens);
  return { promptTokens: Math.max(0, prompt - cached), completionTokens: completion, cachedTokens: cached, totalTokens: num(u.total_tokens) || prompt + completion, reportado: true };
}

function lerArgs(bruto: string): unknown {
  if (!bruto?.trim()) return {};
  try { return JSON.parse(bruto); } catch { /* segue */ }
  const m = bruto.match(/\{[\s\S]*\}/);
  if (m) { try { return JSON.parse(m[0]); } catch { /* segue */ } }
  return { _bruto: bruto };
}

const DESLIGADO = /^(0|off|false|nao|não|no)$/i;
/** O esforço do pensamento: ORQ_ESFORCO (low|medium|high; "0" não manda o campo). Padrão medium. */
export function esforcoDaOrquestra(env: Env): "low" | "medium" | "high" | null {
  const v = env.ORQ_ESFORCO?.trim().toLowerCase();
  if (v && DESLIGADO.test(v)) return null;
  return v === "low" || v === "high" ? v : "medium";
}

/** PURO: o corpo do pedido ao gateway, com as regras do Claude (cabeçalho do arquivo). */
export function corpoDoPedido(p: Pick<PedidoModelo, "mensagens" | "ferramentas" | "proibirFerramentas" | "maxTokens" | "json">, grupoDoModelo: string, env: Env, o: { semEsforco?: boolean } = {}): Record<string, unknown> {
  const esforco = o.semEsforco ? null : esforcoDaOrquestra(env);
  const folga = Number(env.ORQ_FOLGA_PENSAMENTO) >= 0 && env.ORQ_FOLGA_PENSAMENTO?.trim() ? Number(env.ORQ_FOLGA_PENSAMENTO) : FOLGA_PENSAMENTO;
  let mensagens: unknown[] = p.mensagens;
  if (p.json) {
    const i = p.mensagens.findIndex((m) => m.role === "system");
    mensagens = i >= 0
      ? p.mensagens.map((m, k) => (k === i ? { ...m, content: `${m.content}\n\n${INSTRUCAO_JSON}` } : m))
      : [{ role: "system", content: INSTRUCAO_JSON }, ...p.mensagens];
  }
  return {
    model: grupoDoModelo,
    messages: mensagens,
    max_tokens: (p.maxTokens && p.maxTokens > 0 ? p.maxTokens : MAX_TOKENS_PADRAO) + (esforco ? folga : 0),
    ...(esforco ? { reasoning_effort: esforco } : {}),
    ...(p.ferramentas?.length ? { tools: p.ferramentas.map((f) => ({ type: "function", function: f })), ...(p.proibirFerramentas ? { tool_choice: "none" } : {}) } : {}),
  };
}

const RECUSOU_ESFORCO = /reasoning_effort|budget_tokens|output_config|thinking|effort/i;
const RECUSOU_PENSAMENTO = /thinking|bound to a different conversation|signature/i;

export function criarChamarModelo(deps: DepsChamada = {}): ChamarModelo {
  /** o gateway recusou o campo de esforço uma vez: este cliente não manda mais */
  let esforcoRecusado = false;
  return async (p) => {
    const env = deps.env ?? process.env;
    const fetchImpl = deps.fetchImpl ?? fetch;
    if (!gatewayLigado(env)) throw new ErroProvedor("sem_rota", `o gateway não está configurado (GATEWAY_URL) para ${p.modelo}`);
    const chaves = chavesDoGateway(env, p.ledger.agentKey);
    if (!chaves.length) throw new ErroProvedor("sem_rota", `nenhuma key do gateway para ${p.modelo} (GATEWAY_KEY_* / GATEWAY_MASTER_KEY)`);
    const rota = MODELOS[p.modelo].rotas[0];
    const nomeModelo = rota.modelo(env);
    const base = PROVEDORES.gateway.base(env);
    const timeoutChamada = Number(env.ORQ_TIMEOUT_CHAMADA_MS) > 0 ? Number(env.ORQ_TIMEOUT_CHAMADA_MS) : TIMEOUT_CHAMADA_PADRAO;
    let ultimo: unknown = null;
    let mensagens = p.mensagens;
    let semBlocos = false;

    for (const chave of chaves) {
      for (let tentativa = 0; tentativa <= MAX_RETRIES; tentativa++) {
        if (p.prazo.expirou()) throw p.prazo.signal.reason ?? new PrazoEsgotado();
        const prazoChamada = p.prazo.filho(timeoutChamada, `chamada ${nomeModelo}`);
        const t0 = Date.now();
        const registrar = (ok: boolean, uso: Usage, erro: string | null) => {
          try {
            void deps.registrar?.({
              ...p.ledger, model: nomeModelo, provedor: "litellm", rota: "gateway", usage: uso,
              ms: Date.now() - t0, ok, erro: (erro as any) ?? null, alvo: "anthropic",
            });
          } catch { /* ledger nunca derruba a tarefa */ }
        };
        try {
          const res = await fetchImpl(`${base}/chat/completions`, {
            method: "POST", cache: "no-store",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${chave}` },
            body: JSON.stringify(corpoDoPedido({ ...p, mensagens }, nomeModelo, env, { semEsforco: esforcoRecusado })),
            signal: prazoChamada.signal,
          });
          if (!res.ok) {
            const texto = (await res.text().catch(() => "")).slice(0, 300);
            registrar(false, lerUso(null), res.status === 429 ? "rate_limit" : "provedor_fora");
            if (res.status === 400) {
              // 1) os blocos de pensamento devolvidos não passaram: refaz SEM nenhum (permitido) e avisa o laço
              if (!semBlocos && temPensamento(mensagens) && RECUSOU_PENSAMENTO.test(texto)) { mensagens = semPensamento(mensagens); semBlocos = true; tentativa--; continue; }
              // 2) gateway que não conhece o campo de esforço: não manda mais
              if (!esforcoRecusado && RECUSOU_ESFORCO.test(texto)) { esforcoRecusado = true; tentativa--; continue; }
              throw new ErroProvedor("requisicao", `gateway 400 ${texto}`, 400);
            }
            if (res.status === 401 || res.status === 403 || res.status === 404 || res.status === 402) {
              ultimo = new ErroProvedor("auth", `gateway ${res.status} ${texto}`, res.status);
              // key sem o grupo do Claude na allowlist (403), revogada (401) ou sem saldo (402): a próxima key tenta
              break;
            }
            if (RETENTAVEL.has(res.status)) {
              ultimo = new ErroProvedor(res.status === 429 ? "rate_limit" : "provedor", `gateway ${res.status} ${texto}`, res.status);
              if (tentativa === MAX_RETRIES) break;
              const espera = atrasoDeRetry(tentativa, lerRetryAfter(res.headers.get("retry-after")), deps.aleatorio);
              if (espera > p.prazo.restante() - 2_000) break; // não dorme além do prazo
              await esperar(espera, p.prazo);
              continue;
            }
            throw new ErroProvedor("requisicao", `gateway ${res.status} ${texto}`, res.status);
          }
          const dados: any = await res.json();
          const escolha = dados?.choices?.[0];
          const msg = escolha?.message ?? {};
          const uso = lerUso(dados?.usage);
          registrar(true, uso, null);
          const chamadas: ChamadaFerramenta[] = Array.isArray(msg.tool_calls)
            ? msg.tool_calls
              .filter((c: any) => c?.function?.name)
              .map((c: any, i: number) => ({ id: String(c.id || `chamada_${i}`), nome: String(c.function.name), bruto: String(c.function.arguments ?? ""), args: lerArgs(String(c.function.arguments ?? "")) }))
            : [];
          return {
            conteudo: typeof msg.content === "string" ? msg.content : "",
            raciocinio: typeof msg.reasoning_content === "string" ? msg.reasoning_content : undefined,
            ...(Array.isArray(msg.thinking_blocks) && msg.thinking_blocks.length ? { blocosDePensamento: msg.thinking_blocks } : {}),
            ...(semBlocos ? { semPensamento: true } : {}),
            chamadas,
            uso,
            modelo: String(dados?.model || nomeModelo),
            provedor: "gateway",
            ms: Date.now() - t0,
            cortada: escolha?.finish_reason === "length",
          };
        } catch (e) {
          if (e instanceof ErroProvedor && e.classe === "requisicao") throw e;
          // o prazo da TAREFA caiu: não há rota que salve
          if (p.prazo.expirou()) throw p.prazo.signal.reason ?? new PrazoEsgotado();
          // caiu só o prazo DESTA chamada, ou a rede: conta como transitório
          if (ehPrazo(e) || e instanceof TypeError) {
            registrar(false, lerUso(null), "timeout");
            ultimo = e;
            if (tentativa === MAX_RETRIES) break;
            continue;
          }
          throw e;
        } finally {
          prazoChamada.liberar();
        }
      }
    }
    throw ultimo instanceof Error ? ultimo : new ErroProvedor("provedor", `o gateway não respondeu para ${p.modelo}`);
  };
}

/** o padrão de produção: ledger ligado no Prisma (import tardio, como o resto da casa) */
export const chamarModeloPadrao: ChamarModelo = criarChamarModelo({
  registrar: (linha) => import("@/lib/llm/ledger").then((m) => m.registrarTokens(linha)).catch(() => false),
});
