/**
 * Model Router — a escolha de modelo da IDE de Projetos.
 *
 * Dez/2026 (decisão do dono): só existem o CLAUDE e os modelos LOCAIS do nosso servidor, os dois atrás do
 * gateway (lib/llm/envelope). Saíram daqui o Vertex/Gemini, o OpenRouter e a chamada direta a um "LLM local"
 * por URL própria — o local agora é o grupo `zaeon-local-coder` do gateway.
 *
 * Política (critérios objetivos, docs/PROJECTS_AGENTIC_IDE_SPEC.md §5):
 *   - Sonnet → alto volume, edição rápida, iteração, diagramas e documentos.
 *   - Opus   → raciocínio profundo: arquitetura, depuração difícil, plano, refator amplo em autonomia.
 *   - AI_FORCE_LOCAL=on → o modelo local de código primeiro (grátis, na nossa CPU); falhou → o Claude da política.
 *
 * `"gemini"` continua aceito em `forceModel` (clientes antigos mandam isso como "o rápido"): vira Sonnet.
 */
import { MODELO_PADRAO, MODELO_PROFUNDO } from "@/lib/llm/modelos";

// ─── Public types ──────────────────────────────────────────────────────────

export type Provider = "anthropic" | "local";

export type ModelId =
  | "sonnet"   // rápido / volume
  | "opus"     // raciocínio
  | "gemini";  // LEGADO: nome que clientes antigos ainda mandam — tratado como "sonnet"

/** The three IDE maturity levels drive default routing. */
export type IdeLevel = "prototype" | "implementation" | "autonomy";

/** Coarse task class the caller declares so the router can pick a model. */
export type TaskKind =
  | "chat"            // free-form Q&A, explanations
  | "diagram"         // mermaid / C4 / ER generation (prototype)
  | "doc"             // scope/requirements/roadmap summaries (prototype)
  | "edit"            // single-file surgical edit (implementation)
  | "scaffold"        // multi-file project scaffolding (one shot)
  | "filelist"        // plan ONLY the file list (paths + purpose) — small/fast
  | "genfile"         // generate ONE file's content — small/fast
  | "architecture"    // design decisions / ADRs
  | "debug"           // deep debugging / root-cause
  | "refactor"        // wide multi-file refactor (autonomy)
  | "plan";           // agentic plan step (autonomy)

export interface RouteRequest {
  level: IdeLevel;
  task: TaskKind;
  /** Tamanho aproximado do contexto (não muda mais a escolha: os dois degraus têm janela longa). */
  contextTokens?: number;
  /** User override — forces a specific model regardless of policy. */
  forceModel?: ModelId;
  /** Ignorado (o Claude é o único provedor de nuvem). Fica no tipo pelos clientes antigos. */
  allowAnthropic?: boolean;
}

export interface RouteDecision {
  /** "sonnet" ou "opus" — nunca "gemini" (o legado é convertido na entrada). */
  model: ModelId;
  provider: Provider;
  /** O grupo do gateway (lib/llm/modelos), ex.: "claude-sonnet". */
  providerModel: string;
  reason: string;
  /** O que o cliente pediu, quando foi convertido (hoje só "gemini" → sonnet). */
  fallbackFrom?: ModelId;
}

export interface GenerateOptions {
  system?: string;
  prompt: string;
  /** Só vale para o modelo local (o Claude recusa temperatura fora do padrão). */
  temperature?: number;
  maxOutputTokens?: number;
  json?: boolean;
  /** Dono da chamada no ledger. */
  userId?: string | null;
}

export interface GenerateResult {
  text: string;
  decision: RouteDecision;
  usedProvider: Provider;
}

const GRUPO: Record<"sonnet" | "opus", string> = { sonnet: MODELO_PADRAO, opus: MODELO_PROFUNDO };

// ─── Routing policy ────────────────────────────────────────────────────────

/** Pure decision function. Deterministic and unit-testable; no I/O. */
export function route(req: RouteRequest): RouteDecision {
  const decide = (): { model: "sonnet" | "opus"; reason: string; fallbackFrom?: ModelId } => {
    if (req.forceModel === "gemini") return { model: "sonnet", reason: "Pedido antigo de “gemini” → Sonnet (o Google saiu)", fallbackFrom: "gemini" };
    if (req.forceModel) return { model: req.forceModel, reason: `Override do usuário → ${req.forceModel}` };
    if (req.task === "architecture" || req.task === "debug" || req.task === "plan") {
      return { model: "opus", reason: `Tarefa de raciocínio profundo (${req.task}) → Opus` };
    }
    if (req.level === "autonomy" && req.task === "refactor") return { model: "opus", reason: "Refator amplo em modo autonomia → Opus" };
    return { model: "sonnet", reason: `Alto volume / iteração (${req.task}) → Sonnet` };
  };
  const d = decide();
  return { model: d.model, provider: "anthropic", providerModel: GRUPO[d.model], reason: d.reason, ...(d.fallbackFrom ? { fallbackFrom: d.fallbackFrom } : {}) };
}

// ─── Execution ─────────────────────────────────────────────────────────────

const localForcado = (env: Record<string, string | undefined> = process.env) => env.AI_FORCE_LOCAL === "on";

/** Route + execute in one call, pelo envelope. Com AI_FORCE_LOCAL=on tenta o modelo local de código antes. */
export async function generate(req: RouteRequest, opts: GenerateOptions): Promise<GenerateResult> {
  const decision = route(req);
  const pedido = {
    system: opts.system, user: opts.prompt, json: !!opts.json, temperature: opts.temperature,
    maxOutputTokens: opts.maxOutputTokens, pensar: decision.model === "opus" ? ("high" as const) : ("low" as const),
    ctx: { agentKey: "octa", surface: "projetos" as const, userId: opts.userId ?? null, phase: `ide:${req.task}` },
  };
  if (localForcado()) {
    const { gerarLocal } = await import("@/lib/llm/local");
    const r = await gerarLocal({ modelo: "codigo", reserva: [decision.providerModel] }, pedido);
    return r.local
      ? { text: r.texto, decision: { ...decision, provider: "local", providerModel: r.modelo, reason: "AI_FORCE_LOCAL=on → modelo local de código" }, usedProvider: "local" }
      : { text: r.texto, decision, usedProvider: "anthropic" };
  }
  const { gerar } = await import("@/lib/llm/envelope");
  const r = await gerar({ ...pedido, model: decision.providerModel });
  return { text: r.texto, decision, usedProvider: "anthropic" };
}
