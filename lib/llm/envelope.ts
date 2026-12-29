/**
 * lib/llm/envelope.ts — contrato C5: a ÚNICA saída de LLM da camada autônoma (PR-G1/A1).
 *
 *   gerar(req)          → { texto, usage, modelo, provedor, finishReason, ms }
 *   gerarJson<T>()      → gerar({json:true}) + parse com erros diagnósticos (nunca "{}" silencioso)
 *   gerarJsonStreamRes  → o mesmo, EM STREAM (a prévia do rascunho do chat)
 *
 * DEZ/2026 (decisão do dono): só existem DOIS destinos, os dois atrás do gateway LiteLLM da VPS —
 *   · os modelos LOCAIS do nosso servidor (`zaeon-local-*`; o pool `zaeon-pool-*` também aponta pra eles);
 *   · o CLAUDE (Anthropic), em três degraus (lib/llm/modelos): haiku / sonnet / opus.
 * Saíram o Vertex/Google, o Hugging Face e o pool de terceiros. Nome antigo de modelo (`gemini-2.5-flash`,
 * `zaeon-flash`, `zaeon-hf-pro`…) é traduzido aqui para o degrau do Claude: este arquivo é o funil.
 *
 * Sem gateway (GATEWAY_URL) não há IA: o erro é `provedor_fora`, declarado — não existe mais "cair pro Google".
 * Modelo LOCAL que falha relança (quem chama — lib/llm/papeis, lib/llm/local — decide a queda pro Claude).
 * Quedas ENTRE modelos do Claude (opus → sonnet → haiku) moram no gateway (router_settings.fallbacks), não aqui.
 *
 * O Claude 5.x tem regras de pedido próprias, tratadas em `corpoDoPedido`:
 *   · NÃO aceita `temperature` fora do padrão → não mandamos;
 *   · JSON: em vez de `response_format` (que o LiteLLM traduz em tool forçada, e tool forçada dá 400 nos 5.5+),
 *     a instrução vai no system e o parse tolera texto em volta;
 *   · pensa sempre (adaptativo) — o que se regula é o ESFORÇO (`reasoning_effort`), tirado do `pensar` da fase;
 *     se o gateway recusar o campo (LiteLLM antigo), reenvia sem ele e não manda mais;
 *   · `max_tokens` é obrigatório e inclui o pensamento → teto folgado quando quem chama não diz (ou diz pouco).
 * Prazos: os de quem chama foram afinados para modelos muito rápidos; o Claude ganha um piso por degrau.
 *
 * O ledger é fire-and-forget (void registrarTokens) ANTES do return — o turno nunca espera o banco.
 * Normalização de usage e classificação de erro vêm de lib/llm/usage.ts (puro, testado).
 */
import { usageDoOpenAI, classificarErroLlm, chaveDoAgente, gatewayLigado, type Usage, type ClasseErroLlm, USAGE_VAZIO } from "@/lib/llm/usage";
import { registrarTokens, type LedgerCtx } from "@/lib/llm/ledger";
import { parseJsonComLatex } from "@/lib/llm/latexJson";
import { alvoDe, poolConfigurado, type Alvo } from "@/lib/llm/pool";
import { chaveLocal, degrauDoModelo, ehModeloLocal, ehModeloPool, grupoDoDegrau, grupoDoModelo, type Degrau } from "@/lib/llm/modelos";
import type { NivelPensar } from "@/lib/llm/pensar";
import { chamadasDaResposta, ferramentasOpenAI, type ChamadaFerramenta, type DeclaracaoFerramenta } from "@/lib/llm/ferramentas";

/** Só um rótulo de quem chama ("principal" = o Claude; "gateway" = o grupo do pool, hoje o modelo local): toda
 *  chamada sai pelo gateway e quem decide o modelo é `model`. */
export type Rota = "principal" | "gateway";
export type { LedgerCtx, Alvo };
/** Imagem ou PDF que acompanha uma mensagem (base64 puro, sem o prefixo `data:`). Só o Claude lê. */
export type Anexo = { tipo: "imagem" | "pdf"; mime: string; base64: string; nome?: string };
export type Mensagem = { role: "user" | "model"; text: string; anexos?: Anexo[] };
export type GerarReq = {
  system?: string;
  user?: string;                       // ou `messages` — um dos dois
  messages?: Mensagem[];
  /** Imagens/PDFs da pergunta (`user`). Quem lê é o Claude: pedido com anexo nunca vai para modelo local. */
  anexos?: Anexo[];
  /** Ferramentas que o modelo pode chamar (function calling). O que ele pediu volta em `chamadas`. Sem stream. */
  ferramentas?: readonly DeclaracaoFerramenta[];
  json?: boolean;
  /** Nome do modelo. Local (`zaeon-local-*`), Claude (`claude-*`) ou um nome antigo — lib/llm/modelos traduz. */
  model?: string;
  /** Só vale para os modelos locais (o Claude 5.x recusa temperatura fora do padrão). */
  temperature?: number;
  timeoutMs?: number;
  maxOutputTokens?: number;
  /** Ignorado pelo envelope (tudo sai pelo gateway); quem chama usa para escolher o `model`. */
  rota?: Rota;
  /** Quantas vezes a fila já tentou este job (0 = primeira). Só entra no backoff do PoolEsgotadoError. */
  tentativa?: number;
  /** Só em stream: sem o 1º pedaço nesse prazo, desiste (a chamada sem stream assume). */
  prazoPrimeiroMs?: number;
  /** O "pensar" da fase (lib/llm/pensar). No Claude vira o esforço do pedido; ausente = CLAUDE_ESFORCO_PADRAO. */
  pensar?: NivelPensar;
  /** Campos a mais no corpo OpenAI (ex.: desligar o "pensar" de um modelo local). */
  extra?: Record<string, unknown>;
  /** Key explícita do gateway (vence a do agente): a virtual key por pessoa, ou a que enxerga zaeon-local-*. */
  chaveGateway?: string | null;
  ctx: LedgerCtx;
};
export type GerarRes = {
  texto: string;
  usage: Usage;
  modelo: string;
  /** Hoje sempre "litellm" (o gateway). Os outros dois valores são de linhas antigas do ledger. */
  provedor: "vertex" | "litellm" | "huggingface";
  rota: Rota;
  finishReason?: string;
  ms: number;
  /** Quem serviu de verdade: "anthropic" ou "contabo" (pelo header x-litellm-model-id / model do corpo). */
  alvo?: Alvo;
  /** Só em json:true — o texto parseia como JSON (métrica §9.1). */
  jsonValido?: boolean;
  /** Ferramentas que o modelo pediu para chamar (só com `ferramentas` no pedido). */
  chamadas?: ChamadaFerramenta[];
};

/** Erro de LLM já classificado (relançado pelo envelope). `classe` decide quem trata (fila × agente × admin). */
export class ErroLlm extends Error {
  readonly classe: ClasseErroLlm;
  readonly provedor: "vertex" | "litellm" | "huggingface";
  readonly causa: unknown;
  constructor(classe: ClasseErroLlm, provedor: "vertex" | "litellm" | "huggingface", causa: unknown) {
    super(`llm:${classe}: ${String((causa as any)?.message ?? causa).slice(0, 300)}`);
    this.name = "ErroLlm"; this.classe = classe; this.provedor = provedor; this.causa = causa;
  }
}

/** Teto do backoff do pool (G4). */
export const POOL_BACKOFF_MAX_MS = 30 * 60_000;

/**
 * G4 — o grupo do pool não tem quem atenda agora (LiteLLM "No deployments available"). NÃO é erro de app:
 * a fila adia o job (lib/queue/reenfileirar.ts) e ele expira em 24h. O LiteLLM NÃO manda
 * Retry-After nesse 429 (issue #27823): sem header, o backoff é NOSSO — 60s × 2^tentativa, teto 30min.
 */
export class PoolEsgotadoError extends ErroLlm {
  readonly retryAfterMs: number;
  readonly alvosTentados: Alvo[];
  constructor(retryAfterMs: number, alvosTentados: Alvo[], causa: unknown) {
    super("pool_esgotado", "litellm", causa);
    this.name = "PoolEsgotadoError"; this.retryAfterMs = retryAfterMs; this.alvosTentados = alvosTentados;
  }
}

/** PURO. Header retry-after (s) → ms; senão "try again in N seconds" do corpo; senão 60s × 2^tentativa. Teto 30min. */
export function retryAfterDoPool(e: unknown, tentativa = 0): number {
  const hdr = Number((e as any)?.retryAfter);
  if (Number.isFinite(hdr) && hdr > 0) return Math.min(hdr * 1000, POOL_BACKOFF_MAX_MS);
  const m = /try again in (\d+(?:\.\d+)?)\s*s/i.exec(String((e as any)?.body ?? (e as any)?.message ?? ""));
  if (m) return Math.min(Math.ceil(Number(m[1]) * 1000), POOL_BACKOFF_MAX_MS);
  return Math.min(60_000 * 2 ** Math.max(0, Math.floor(tentativa)), POOL_BACKOFF_MAX_MS);
}

// ───────────────────────────── transporte (injetável p/ teste) ─────────────────────────────
type Env = Record<string, string | undefined>;
export type RespostaBruta = { texto: string; usage: Usage; finishReason?: string; modelo: string; modelId?: string | null; chamadas?: ChamadaFerramenta[] };
export type Deps = { fetchImpl?: typeof fetch; env?: Env; registrar?: typeof registrarTokens; agora?: () => number };

const numEnv = (v: string | undefined, padrao: number) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : padrao; };

/** Prazo de quem não disse prazo. (SCHOLAR_GEMINI_TIMEOUT_MS é o nome antigo da mesma env.) */
const prazoPadrao = (env: Env) => numEnv(env.LLM_TIMEOUT_MS ?? env.SCHOLAR_GEMINI_TIMEOUT_MS, 60_000);

/**
 * Piso do prazo no Claude, por degrau. Os prazos das chamadas (12 s na ação, 30 s no rascunho…) foram medidos
 * com modelos que devolviam a resposta inteira em 1–2 s; o Claude pensa antes de escrever. Sem o piso, o
 * rascunho estouraria o prazo no meio da resposta. Afinar com CLAUDE_PRAZO_MIN_{RAPIDO,PADRAO,PROFUNDO}_MS.
 */
const PISO_PADRAO_MS: Readonly<Record<Degrau, number>> = { rapido: 15_000, padrao: 45_000, profundo: 90_000 };
export function prazoDoPedido(req: Pick<GerarReq, "timeoutMs">, grupo: string, env: Env = process.env): number {
  const pedido = req.timeoutMs ?? prazoPadrao(env);
  if (ehModeloLocal(grupo) || ehModeloPool(grupo)) return pedido;
  const d = degrauDoModelo(grupo, env);
  return Math.max(pedido, numEnv(env[`CLAUDE_PRAZO_MIN_${d.toUpperCase()}_MS`], PISO_PADRAO_MS[d]));
}

/** Teto de saída no Claude: obrigatório na API e INCLUI o pensamento — pedir pouco devolve resposta vazia. */
const MAX_TOKENS_PISO = 2_048;
export function maxTokensDoPedido(req: Pick<GerarReq, "maxOutputTokens">, env: Env = process.env): number {
  return req.maxOutputTokens ? Math.max(req.maxOutputTokens, MAX_TOKENS_PISO) : numEnv(env.CLAUDE_MAX_TOKENS, 16_000);
}

const ESFORCO_DO_PENSAR: Readonly<Record<NivelPensar, "low" | "medium" | "high">> = { minimal: "low", low: "low", medium: "medium", high: "high" };
const DESLIGADO = /^(0|off|false|nao|não|no)$/i;
/** O esforço do pedido ao Claude. `CLAUDE_ESFORCO=0` não manda o campo; sem `pensar`, vale CLAUDE_ESFORCO_PADRAO (medium). */
export function esforcoDoPedido(pensar: NivelPensar | undefined, env: Env = process.env): "low" | "medium" | "high" | null {
  const f = env.CLAUDE_ESFORCO?.trim();
  if (f && DESLIGADO.test(f)) return null;
  if (pensar) return ESFORCO_DO_PENSAR[pensar];
  const p = env.CLAUDE_ESFORCO_PADRAO?.trim().toLowerCase();
  return p === "low" || p === "medium" || p === "high" ? p : "medium";
}
/** O gateway recusou o campo de esforço uma vez (LiteLLM que ainda traduz para orçamento de pensamento): não manda mais. */
const esforco = { recusado: false };
/** (testes) */
export const _zerarEsforcoRecusado = () => { esforco.recusado = false; };
const recusouEsforco = (e: unknown): boolean =>
  (e as any)?.status === 400 && /reasoning_effort|budget_tokens|output_config|thinking|effort/i.test(`${(e as any)?.message ?? ""} ${(e as any)?.body ?? ""}`);

/** O que entra no system do Claude quando o pedido é json:true (no lugar do response_format). */
export const INSTRUCAO_JSON = "FORMATO DA SAÍDA: responda SOMENTE com um objeto JSON válido — nenhum texto antes ou depois, sem cercas de código (```).";

/** histórico (messages) + pergunta (user) — os dois podem vir juntos. */
function contentsDe(req: GerarReq): Mensagem[] {
  const out: Mensagem[] = [...(req.messages ?? [])];
  const anexos = req.anexos?.length ? req.anexos : undefined;
  if ((req.user != null && req.user !== "") || anexos) out.push({ role: "user", text: req.user ?? "", ...(anexos ? { anexos } : {}) });
  if (!out.length) out.push({ role: "user", text: "" });
  return out;
}

/** O pedido leva imagem ou PDF? */
export const temAnexo = (req: Pick<GerarReq, "anexos" | "messages">): boolean =>
  Boolean(req.anexos?.length) || Boolean(req.messages?.some((m) => m.anexos?.length));

/**
 * O grupo do gateway de um pedido. Anexo (imagem/PDF) só o Claude lê: pedido com anexo que pediu modelo local
 * ou pool vai para o Claude padrão — nunca perde o anexo em silêncio.
 */
export function grupoDoPedido(req: Pick<GerarReq, "model" | "anexos" | "messages">, env: Env = process.env): string {
  const g = grupoDoModelo(req.model, env);
  return temAnexo(req) && (ehModeloLocal(g) || ehModeloPool(g)) ? grupoDoDegrau("padrao", env) : g;
}

type ParteOpenAI = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string; format: string } } | { type: "file"; file: { file_data: string } };
/**
 * PURO: o `content` de uma mensagem. Sem anexo é a string de sempre; com anexo, as partes no formato que o LiteLLM
 * traduz para o Claude — imagem como `image_url` (data URL) e PDF como `file` (data URL). O anexo vem ANTES do texto
 * (o Claude lê melhor o documento primeiro e a pergunta depois).
 */
export function conteudoDaMensagem(m: Mensagem): string | ParteOpenAI[] {
  if (!m.anexos?.length) return m.text;
  const partes: ParteOpenAI[] = m.anexos.map((a) => {
    const b64 = a.base64.replace(/^data:[^;,]+;base64,/, "");
    return a.tipo === "pdf"
      ? { type: "file", file: { file_data: `data:application/pdf;base64,${b64}` } }
      : { type: "image_url", image_url: { url: `data:${a.mime};base64,${b64}`, format: a.mime } };
  });
  if (m.text) partes.push({ type: "text", text: m.text });
  return partes;
}

/** PURO: o corpo OpenAI do pedido, com as regras do Claude (cabeçalho do arquivo) ou as do modelo local. */
export function corpoDoPedido(req: GerarReq, grupo: string, env: Env = process.env, o: { stream?: boolean; semEsforco?: boolean } = {}): Record<string, unknown> {
  const claude = !ehModeloLocal(grupo) && !ehModeloPool(grupo);
  const system = claude && req.json ? [req.system, INSTRUCAO_JSON].filter(Boolean).join("\n\n") : req.system;
  const messages: { role: string; content: string | ParteOpenAI[] }[] = [];
  if (system) messages.push({ role: "system", content: system });
  for (const m of contentsDe(req)) messages.push({ role: m.role === "model" ? "assistant" : "user", content: conteudoDaMensagem(m) });
  const e = claude && !o.semEsforco && !esforco.recusado ? esforcoDoPedido(req.pensar, env) : null;
  return {
    model: grupo, messages,
    ...(claude
      ? { max_tokens: maxTokensDoPedido(req, env), ...(e ? { reasoning_effort: e } : {}) }
      : {
          temperature: req.temperature ?? (req.json ? 0.2 : 0.5),
          ...(req.maxOutputTokens ? { max_tokens: req.maxOutputTokens } : {}),
          ...(req.json ? { response_format: { type: "json_object" } } : {}),
        }),
    ...(req.ferramentas?.length ? { tools: ferramentasOpenAI(req.ferramentas) } : {}),
    ...(o.stream ? { stream: true, stream_options: { include_usage: true } } : {}),
    ...(req.extra ?? {}),
  };
}

const erroHttp = (status: number, bruto: string, retryAfter: string | null) => {
  let body: any = null;
  try { body = JSON.parse(bruto); } catch { /* corpo de erro que não é JSON */ }
  return Object.assign(new Error(body?.error?.message ?? body?.message ?? `gateway HTTP ${status}: ${bruto.slice(0, 120)}`), { status, body: bruto, retryAfter });
};

async function viaGateway(corpo: Record<string, unknown>, url: string, key: string, f: typeof fetch, prazoMs: number): Promise<RespostaBruta> {
  const r = await f(`${url.replace(/\/+$/, "")}/v1/chat/completions`, {
    method: "POST", cache: "no-store", // o fetch do Next tem data cache; LLM nunca é cacheável
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify(corpo),
    signal: AbortSignal.timeout(prazoMs),
  });
  const bruto = await r.text();
  if (!r.ok) throw erroHttp(r.status, bruto, r.headers.get("retry-after"));
  let body: any = null;
  try { body = JSON.parse(bruto); } catch { throw Object.assign(new Error(`gateway: resposta não-JSON (HTTP ${r.status}): ${bruto.slice(0, 80)}`), { status: r.status, naoJson: true }); }
  const chamadas = chamadasDaResposta(body?.choices?.[0]?.message);
  return {
    texto: String(body?.choices?.[0]?.message?.content ?? "").trim(),
    usage: usageDoOpenAI(body?.usage),
    finishReason: body?.choices?.[0]?.finish_reason,
    modelo: typeof body?.model === "string" && body.model ? body.model : String(corpo.model),
    modelId: r.headers.get("x-litellm-model-id"),
    ...(chamadas.length ? { chamadas } : {}),
  };
}

/**
 * O mesmo pedido EM STREAM (SSE do gateway). `onTexto(acumulado)` a cada pedaço de TEXTO. Dois prazos: o total e,
 * se pedido, o do 1º sinal de vida — pedaço de texto OU de pensamento (o Claude pensa antes de escrever; contar só
 * texto faria todo rascunho estourar o prazo da primeira palavra).
 */
async function viaGatewayStream(
  corpo: Record<string, unknown>, url: string, key: string, f: typeof fetch, prazoMs: number,
  prazoPrimeiroMs: number | undefined, onTexto: (acumulado: string) => void,
): Promise<RespostaBruta> {
  const ctrl = new AbortController();
  const total = setTimeout(() => ctrl.abort(new Error(`timeout: resposta em stream passou de ${prazoMs}ms`)), prazoMs);
  let primeiro: ReturnType<typeof setTimeout> | undefined = prazoPrimeiroMs
    ? setTimeout(() => ctrl.abort(new Error(`timeout: sem o 1º pedaço em ${prazoPrimeiroMs}ms`)), prazoPrimeiroMs) : undefined;
  const vivo = () => { if (primeiro) { clearTimeout(primeiro); primeiro = undefined; } };
  let acc = "", usage: Usage = USAGE_VAZIO, finishReason: string | undefined, modelo = String(corpo.model);
  try {
    const r = await f(`${url.replace(/\/+$/, "")}/v1/chat/completions`, {
      method: "POST", cache: "no-store",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify(corpo),
      signal: ctrl.signal,
    });
    if (!r.ok || !r.body) throw erroHttp(r.status, await r.text().catch(() => ""), r.headers.get("retry-after"));
    const reader = r.body.getReader();
    const dec = new TextDecoder();
    let buf = "";
    for (;;) {
      const lido = await reader.read();
      if (lido.done) break;
      buf += dec.decode(lido.value, { stream: true });
      let i: number;
      while ((i = buf.indexOf("\n")) >= 0) {
        const linha = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (!linha.startsWith("data:")) continue;
        const dado = linha.slice(5).trim();
        if (dado === "[DONE]") continue;
        let j: any;
        try { j = JSON.parse(dado); } catch { continue; }
        if (j?.error) throw Object.assign(new Error(String(j.error?.message ?? "erro no stream do gateway")), { status: Number(j.error?.code) || 500, body: dado });
        if (j?.usage) usage = usageDoOpenAI(j.usage);
        if (typeof j?.model === "string" && j.model) modelo = j.model;
        const escolha = j?.choices?.[0];
        if (escolha?.finish_reason) finishReason = escolha.finish_reason;
        const delta = escolha?.delta;
        if (delta?.reasoning_content || delta?.thinking_blocks) vivo();
        const pedaco = typeof delta?.content === "string" ? delta.content : "";
        if (!pedaco) continue;
        vivo();
        acc += pedaco;
        try { onTexto(acc); } catch { /* a prévia é enfeite */ }
      }
    }
    return { texto: acc.trim(), usage, finishReason, modelo, modelId: r.headers.get("x-litellm-model-id") };
  } catch (e) {
    // abortado pelos NOSSOS prazos: o motivo que diz qual prazo estourou vale mais que o "AbortError" do fetch
    throw ctrl.signal.aborted && ctrl.signal.reason instanceof Error ? ctrl.signal.reason : e;
  } finally {
    clearTimeout(total);
    if (primeiro) clearTimeout(primeiro);
  }
}

/** Tira SÓ a cerca ```json em VOLTA do JSON. Antes apagava todo ``` do texto — inclusive o ```python de DENTRO da
 *  resposta da Aura, e o código saía como parágrafo, com o `# comentário` virando título (#634). */
export function semCercaJson(texto: string): string {
  return String(texto ?? "").trim().replace(/^```(?:json)?[ \t]*\n?/i, "").replace(/\n?```$/, "").trim();
}

/**
 * O JSON de dentro de uma resposta: sem a cerca e, se ainda houver frase em volta ("Aqui está: {...}"), só do
 * primeiro `{`/`[` ao último `}`/`]`. Sem `response_format`, é isto que garante o parse no Claude.
 */
export function jsonDaResposta(texto: string): string {
  const t = semCercaJson(texto);
  if (!t || t[0] === "{" || t[0] === "[") return t;
  const ini = t.search(/[{[]/);
  if (ini < 0) return t;
  const fim = Math.max(t.lastIndexOf("}"), t.lastIndexOf("]"));
  return fim > ini ? t.slice(ini, fim + 1) : t;
}

/** O texto de uma resposta json:true parseia? (cerca ```json e frase em volta toleradas, como no gerarJson). */
export function textoJsonValido(texto: string): boolean {
  const t = jsonDaResposta(texto);
  if (!t) return false;
  try { JSON.parse(t); return true; } catch { return false; }
}

/** 403 do LiteLLM "modelo não liberado pra esta key" — a próxima key da fila tenta (não é auth quebrada). */
const keySemModelo = (e: unknown): boolean => /key_model_access_denied|not available for this api key|not allowed to access model/i.test(`${(e as any)?.message ?? ""} ${(e as any)?.body ?? ""}`);

/**
 * As keys do gateway a tentar, em ordem, sem repetir: a explícita do pedido → a do agente → (modelo local) a que
 * enxerga zaeon-local-* → a mestra. A próxima só entra se a anterior NÃO tem o modelo na allowlist: as virtual
 * keys dos agentes nasceram antes dos grupos do Claude (regerar: scripts/gateway-keys.mjs).
 */
export function chavesDoPedido(req: Pick<GerarReq, "chaveGateway" | "ctx">, local: boolean, env: Env = process.env): string[] {
  const fila = [req.chaveGateway?.trim(), chaveDoAgente(req.ctx.agentKey, env), local ? chaveLocal(env) : null, env.GATEWAY_MASTER_KEY?.trim()];
  return [...new Set(fila.filter((k): k is string => Boolean(k)))];
}

const avisouKeySemModelo = new Set<string>();

// ───────────────────────────── gerar ─────────────────────────────
export async function gerar(req: GerarReq, deps: Deps = {}): Promise<GerarRes> {
  return executar(req, deps);
}

async function executar(req: GerarReq, deps: Deps, onTexto?: (acumulado: string) => void): Promise<GerarRes> {
  const env = deps.env ?? process.env;
  const agora = deps.agora ?? Date.now;
  const registrar = deps.registrar ?? registrarTokens;
  const f = deps.fetchImpl ?? fetch;
  const grupo = grupoDoPedido(req, env);
  const local = ehModeloLocal(grupo), pool = ehModeloPool(grupo);
  const ini = agora();

  const jsonValido = (texto: string) => (req.json ? textoJsonValido(texto) : undefined);
  const gravar = (usage: Usage, ok: boolean, erro: ClasseErroLlm | null, m: string, alvo: Alvo, jv?: boolean) =>
    void registrar({ ...req.ctx, model: m, provedor: "litellm", rota: "gateway", usage, ms: agora() - ini, ok, erro, alvo, jsonValido: jv ?? null }).catch(() => undefined);
  const falhar = (classe: ClasseErroLlm, causa: unknown): never => {
    gravar(USAGE_VAZIO, false, classe, grupo, alvoDe(grupo));
    throw new ErroLlm(classe, "litellm", causa);
  };

  if (!gatewayLigado(env)) falhar("provedor_fora", new Error("IA indisponível: o gateway não está configurado (GATEWAY_URL)"));
  const chaves = chavesDoPedido(req, local || pool, env);
  if (!chaves.length) falhar("auth", new Error(`agente ${req.ctx.agentKey} sem key do gateway (GATEWAY_KEY_* / GATEWAY_MASTER_KEY)`));

  const url = env.GATEWAY_URL!.trim();
  const prazo = prazoDoPedido(req, grupo, env);
  const pedir = (key: string, semEsforco: boolean) => {
    const corpo = corpoDoPedido(req, grupo, env, { stream: Boolean(onTexto), semEsforco });
    return onTexto
      ? viaGatewayStream(corpo, url, key, f, prazo, req.prazoPrimeiroMs ? Math.max(req.prazoPrimeiroMs, local || pool ? 0 : 20_000) : undefined, onTexto)
      : viaGateway(corpo, url, key, f, prazo);
  };

  for (let i = 0; i < chaves.length; i++) {
    try {
      let r: RespostaBruta;
      try { r = await pedir(chaves[i], false); }
      catch (e) {
        if (local || pool || esforco.recusado || !recusouEsforco(e)) throw e;
        esforco.recusado = true;
        console.warn("[llm] o gateway recusou o campo de esforço do Claude — reenviando sem ele (e não mando mais)");
        r = await pedir(chaves[i], true);
      }
      const alvo = alvoDe(r.modelo, r.modelId), jv = jsonValido(r.texto);
      gravar(r.usage, true, null, r.modelo, alvo, jv);
      const { modelId: _id, ...resto } = r;
      return { ...resto, provedor: "litellm", rota: "gateway", ms: agora() - ini, alvo, ...(jv === undefined ? {} : { jsonValido: jv }) };
    } catch (e) {
      if (keySemModelo(e) && i < chaves.length - 1) {
        if (!avisouKeySemModelo.has(req.ctx.agentKey)) {
          avisouKeySemModelo.add(req.ctx.agentKey);
          console.warn(`[llm] a key do agente ${req.ctx.agentKey} não libera ${grupo} — tentando a próxima (regere com scripts/gateway-keys.mjs)`);
        }
        continue;
      }
      let classe: ClasseErroLlm = (e as any)?.naoJson ? "resposta_nao_json" : classificarErroLlm(e);
      // 429 com retry-after num grupo do pool = não há quem atenda agora (G4): a fila adia.
      if (pool && (classe === "rate_limit" || classe === "cota_esgotada") && (e as any)?.retryAfter) classe = "pool_esgotado";
      // "No deployments available" FORA do pool = o Claude em cooldown no gateway: é provedor fora, não fila do pool.
      if (!pool && classe === "pool_esgotado") classe = "provedor_fora";
      gravar(USAGE_VAZIO, false, classe, grupo, alvoDe(grupo));
      if (classe === "pool_esgotado") throw new PoolEsgotadoError(retryAfterDoPool(e, req.tentativa), poolConfigurado(env), e);
      throw new ErroLlm(classe, "litellm", e);
    }
  }
  throw new ErroLlm("auth", "litellm", new Error("nenhuma key do gateway serviu")); // inalcançável: o laço sempre retorna ou lança
}

/** = gerar({json:true}) + parse, devolvendo TAMBÉM a resposta bruta (usage) — para quem reconcilia orçamento. */
export async function gerarJsonRes<T>(req: GerarReq, deps: Deps = {}): Promise<{ valor: T; res: GerarRes }> {
  return parsearJsonRes<T>(await gerar({ ...req, json: true }, deps));
}

/** Falha de stream que a chamada sem stream ainda pode salvar (teto, auth e crédito NÃO: repetir não muda nada). */
const streamPedeRepeticao = (c: ClasseErroLlm): boolean => c === "timeout" || c === "provedor_fora" || c === "outro" || c === "resposta_nao_json";

/**
 * = gerarJsonRes, mas EM STREAM: `onTexto(acumulado)` recebe o JSON ainda incompleto a cada pedaço — o rascunho do
 * chat tira dali a PRÉVIA da resposta (lib/agent/previa). Só no Claude: modelo local e pool seguem pela chamada
 * normal. O stream falhou ou voltou vazio → a chamada normal responde (a prévia já mostrada fica até o final
 * substituí-la). O ledger grava cada tentativa.
 */
export async function gerarJsonStreamRes<T>(req: GerarReq, onTexto: (acumulado: string) => void, deps: Deps = {}): Promise<{ valor: T; res: GerarRes }> {
  const env = deps.env ?? process.env;
  const grupo = grupoDoPedido(req, env);
  if (ehModeloLocal(grupo) || ehModeloPool(grupo)) return gerarJsonRes<T>(req, deps);
  let res: GerarRes;
  try {
    res = await executar({ ...req, json: true }, deps, onTexto);
  } catch (e) {
    if (e instanceof ErroLlm && streamPedeRepeticao(e.classe)) return gerarJsonRes<T>(req, deps);
    throw e;
  }
  if (!res.texto.trim()) return gerarJsonRes<T>(req, deps);
  return parsearJsonRes<T>(res);
}

/**
 * Texto corrido EM STREAM (conversa que a pessoa lê enquanto chega): `onTexto(acumulado)` a cada pedaço. Mesma rede
 * de segurança do JSON em stream — modelo local/pool e stream que falha ou volta vazio seguem pela chamada normal,
 * e o texto inteiro é entregue de uma vez no fim (quem chama compara com o que já mostrou).
 */
export async function gerarStream(req: GerarReq, onTexto: (acumulado: string) => void, deps: Deps = {}): Promise<GerarRes> {
  const env = deps.env ?? process.env;
  const grupo = grupoDoPedido(req, env);
  const inteiro = async () => { const r = await gerar(req, deps); if (r.texto) { try { onTexto(r.texto); } catch { /* quem mostra é quem chama */ } } return r; };
  // modelo local/pool não tem stream aqui; e com ferramentas a resposta pode ser uma CHAMADA (sem texto) — vai inteira
  if (ehModeloLocal(grupo) || ehModeloPool(grupo) || req.ferramentas?.length) return inteiro();
  let res: GerarRes;
  try {
    res = await executar(req, deps, onTexto);
  } catch (e) {
    if (e instanceof ErroLlm && streamPedeRepeticao(e.classe)) return inteiro();
    throw e;
  }
  return res.texto.trim() ? res : inteiro();
}

function parsearJsonRes<T>(res: GerarRes): { valor: T; res: GerarRes } {
  const cleaned = jsonDaResposta(res.texto);
  if (!cleaned) throw new ErroLlm("outro", res.provedor, new Error(`O modelo retornou resposta vazia (finishReason=${res.finishReason ?? "?"})`));
  // LaTeX com UMA barra dentro do JSON ("$\frac{a}{b}$", "$\rightarrow$") viraria form feed/retorno de carro no
  // parse — os "caracteres errados" nas fórmulas e reações dos trabalhos. lib/llm/latexJson repara antes.
  try { return { valor: parseJsonComLatex<T>(cleaned), res }; }
  catch { throw new ErroLlm("resposta_nao_json", res.provedor, new Error(`O modelo retornou JSON inválido (finishReason=${res.finishReason ?? "?"}): ${cleaned.slice(0, 160)}`)); }
}

/** = gerar({json:true}) + parse. Erros diagnósticos (nunca "{}" silencioso). */
export async function gerarJson<T>(req: GerarReq, deps: Deps = {}): Promise<T> {
  return (await gerarJsonRes<T>(req, deps)).valor;
}

export { classificarErroLlm } from "@/lib/llm/usage";
