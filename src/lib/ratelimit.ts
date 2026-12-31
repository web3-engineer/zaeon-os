/**
 * Rate limiting das rotas de IA via @upstash/ratelimit (sliding window).
 *
 * Best-effort: sem env do Redis, `guard()` libera tudo (no-op) — nunca derruba
 * a rota por causa de infra. Protege o custo do Gemini e evita abuso.
 *
 * Uso numa rota:
 *   const rl = await guard(req, "ai-chat");
 *   if (!rl.ok) return rl.response;   // 429 pronto
 */
import { Ratelimit } from "@upstash/ratelimit";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/src/lib/auth";
import { redis } from "@/src/lib/redis";
import { redisEnabled } from "@/src/lib/cache";
import { comRedis, redisPausado } from "@/lib/redisDisjuntor";

// Limites por "classe" de rota. Ajuste fino aqui.
const LIMITS = {
  // rotas caras de IA: 20 req / 60s por usuário
  "ai-heavy": { tokens: 20, window: "60 s" as const },
  // rotas de IA leves/cache-friendly: 40 req / 60s
  "ai-light": { tokens: 40, window: "60 s" as const },
  // tempo real do lounge (fallback de posição sem client events): 4 Hz + heartbeat ≈ 270/min → 360/min por usuário
  "lounge-pos": { tokens: 360, window: "60 s" as const },
  // a VOZ da Zaeon no tutorial do cyberespaço (~10–15 falas fixas pré-geradas + as gerativas): limite PRÓPRIO, pra não
  // comer o "ai-heavy" do laboratório
  "cyber-voz": { tokens: 40, window: "60 s" as const },
  // as CORRIDAS de moto do cyberespaço: gravar o tempo / ler o ranking
  "cyber-corrida": { tokens: 30, window: "60 s" as const },
  // a ponte de login do app de computador (lib/auth/appLogin.ts): pedir o código e trocar o código
  "login-app": { tokens: 5, window: "60 s" as const },
  // o SITE sem login (onboarding da landing): cada pedido custa uma chamada de modelo paga e não há conta por trás —
  // por IP, folgado para uma conversa de cadastro (5–8 mensagens) e curto para quem quiser gastar a chave dos outros
  "site-publico": { tokens: 12, window: "60 s" as const },
} as const;

type Bucket = keyof typeof LIMITS;

const limiters: Partial<Record<Bucket, Ratelimit>> = {};
function limiter(bucket: Bucket): Ratelimit | null {
  if (!redisEnabled) return null;
  if (!limiters[bucket]) {
    const cfg = LIMITS[bucket];
    limiters[bucket] = new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(cfg.tokens, cfg.window),
      prefix: `rl:${bucket}`,
      analytics: false,
    });
  }
  return limiters[bucket]!;
}

/** Identidade do chamador: e-mail do usuário logado, senão IP. */
async function callerId(req: Request): Promise<string> {
  try {
    const session = await getServerSession(authOptions);
    if (session?.user?.email) return `u:${session.user.email}`;
  } catch { /* ignore */ }
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || req.headers.get("x-real-ip") || "anon";
  return `ip:${ip}`;
}

export type Guard = { ok: true } | { ok: false; response: NextResponse };

/**
 * Aplica o rate limit. `name` só rotula a chave (granularidade por rota);
 * `bucket` escolhe o limite. Devolve {ok:true} ou {ok:false, response:429}.
 */
export async function guard(req: Request, name: string, bucket: Bucket = "ai-heavy"): Promise<Guard> {
  const rl = limiter(bucket);
  if (!rl) return { ok: true }; // Redis off → não limita
  if (redisPausado()) return { ok: true }; // #641: o Redis falhou há pouco → nem espera (lib/redisDisjuntor)
  try {
    const id = await callerId(req);
    // #641: com prazo — o Upstash fora segurava cada mensagem ~5 s; agora, no máximo meio segundo (e só a 1ª)
    const { success, limit, remaining, reset } = await comRedis(() => rl.limit(`${name}:${id}`));
    if (success) return { ok: true };
    const retry = Math.max(1, Math.ceil((reset - Date.now()) / 1000));
    return {
      ok: false,
      response: NextResponse.json(
        { error: "rate_limited", message: "Muitas requisições. Tente de novo em instantes.", retryAfter: retry },
        { status: 429, headers: { "Retry-After": String(retry), "X-RateLimit-Limit": String(limit), "X-RateLimit-Remaining": String(remaining) } },
      ),
    };
  } catch {
    return { ok: true }; // falha de infra não bloqueia
  }
}
