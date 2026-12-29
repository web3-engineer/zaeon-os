/**
 * lib/estudo/gerador/modelo — o modelo FORTE do gerador, em cadeia: o grupo do gateway (`ESTUDO_GERADOR_MODELO`,
 * padrão claude-opus) → claude-sonnet. O 1º que devolver JSON vence. Não há mais Hugging Face nem Google atrás
 * (dez/2026): sem ANTHROPIC_API_KEY no gateway o gerador falha com erro claro ("modelo").
 */
import { MODELO_PADRAO, MODELO_PROFUNDO } from "@/lib/llm/modelos";
import type { GerarReq, GerarRes } from "@/lib/llm/envelope";
import type { NivelPensar } from "@/lib/llm/pensar";

type Env = Record<string, string | undefined>;
type GerarJson = <T>(req: GerarReq) => Promise<{ valor: T; res: GerarRes }>;

export class ErroGerador extends Error {
  constructor(public motivo: "modelo" | "formato") {
    super(`gerador: ${motivo}`);
    this.name = "ErroGerador";
  }
}

export async function gerarForte<T>(
  system: string, user: string,
  a: { timeoutMs: number; userId: string; fase: string; temperature?: number; maxOutputTokens?: number; /** quanto o modelo pensa antes de responder */ pensar?: NivelPensar },
  deps: { gerar?: GerarJson; env?: Env } = {},
): Promise<T> {
  const env = deps.env ?? process.env;
  const gerar: GerarJson = deps.gerar ?? (async <U,>(req: GerarReq) => (await import("@/lib/llm/envelope")).gerarJsonRes<U>(req));
  const ctx = { agentKey: "aura", surface: "estudos", userId: a.userId, phase: `estudo-gerar-${a.fase}` } as GerarReq["ctx"];
  const base = { system, user, timeoutMs: a.timeoutMs, temperature: a.temperature ?? 0.5, maxOutputTokens: a.maxOutputTokens ?? 8_000, ...(a.pensar ? { pensar: a.pensar } : {}), ctx };
  for (const req of cadeia(base, env)) {
    try { return (await gerar<T>(req)).valor; } catch (e) {
      console.warn("[estudo-gerar] modelo falhou:", req.model ?? "?", (e as Error)?.message);
    }
  }
  throw new ErroGerador("modelo");
}

const cadeia = (base: GerarReq, env: Env): GerarReq[] => {
  const forte = env.ESTUDO_GERADOR_MODELO?.trim() || MODELO_PROFUNDO;
  return [...new Set([forte, MODELO_PADRAO])].map((model) => ({ ...base, model }));
};

type GerarTexto = (req: GerarReq) => Promise<{ texto: string }>;
/** a mesma cadeia, devolvendo TEXTO (a lição sai em markdown: JSON com código dentro quebrava) — o 1º não vazio vence */
export async function gerarForteTexto(
  system: string, user: string,
  a: { timeoutMs: number; userId: string; fase: string; temperature?: number; maxOutputTokens?: number },
  deps: { gerar?: GerarTexto; env?: Env } = {},
): Promise<string> {
  const env = deps.env ?? process.env;
  const gerar: GerarTexto = deps.gerar ?? (async (req) => (await import("@/lib/llm/envelope")).gerar(req));
  const ctx = { agentKey: "aura", surface: "estudos", userId: a.userId, phase: `estudo-gerar-${a.fase}` } as GerarReq["ctx"];
  const base = { system, user, timeoutMs: a.timeoutMs, temperature: a.temperature ?? 0.5, maxOutputTokens: a.maxOutputTokens ?? 8_000, ctx };
  for (const req of cadeia(base, env)) {
    try {
      const t = (await gerar(req)).texto?.trim();
      if (t) return t;
      console.warn("[estudo-gerar] modelo voltou vazio:", req.model ?? "?");
    } catch (e) {
      console.warn("[estudo-gerar] modelo falhou:", req.model ?? "?", (e as Error)?.message);
    }
  }
  throw new ErroGerador("modelo");
}
