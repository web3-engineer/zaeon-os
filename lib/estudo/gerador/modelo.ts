/**
 * lib/estudo/gerador/modelo — o modelo FORTE do gerador, em cadeia: o grupo do gateway (`ESTUDO_GERADOR_MODELO`,
 * padrão claude-opus) → zaeon-hf-pro (gateway) → Google (o padrão do envelope). O 1º que devolver JSON vence.
 * Em prod sem ANTHROPIC_API_KEY o Opus dá erro e o hf-pro responde (desenho §Restrições).
 */
import type { GerarReq, GerarRes } from "@/lib/llm/envelope";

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
  a: { timeoutMs: number; userId: string; fase: string; temperature?: number; maxOutputTokens?: number },
  deps: { gerar?: GerarJson; env?: Env } = {},
): Promise<T> {
  const env = deps.env ?? process.env;
  const gerar: GerarJson = deps.gerar ?? (async <U,>(req: GerarReq) => (await import("@/lib/llm/envelope")).gerarJsonRes<U>(req));
  const ctx = { agentKey: "aura", surface: "estudos", userId: a.userId, phase: `estudo-gerar-${a.fase}` } as GerarReq["ctx"];
  const base = { system, user, timeoutMs: a.timeoutMs, temperature: a.temperature ?? 0.5, maxOutputTokens: a.maxOutputTokens ?? 8_000, ctx };
  const tentativas: GerarReq[] = [
    { ...base, model: env.ESTUDO_GERADOR_MODELO?.trim() || "claude-opus", rota: "gateway" },
    { ...base, model: "zaeon-hf-pro", rota: "gateway" },
    base,
  ];
  for (const req of tentativas) {
    try { return (await gerar<T>(req)).valor; } catch (e) {
      console.warn("[estudo-gerar] modelo falhou:", req.model ?? "google", (e as Error)?.message);
    }
  }
  throw new ErroGerador("modelo");
}
