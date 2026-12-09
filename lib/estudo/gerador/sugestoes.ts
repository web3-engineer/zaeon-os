/**
 * lib/estudo/gerador/sugestoes — os temas que o Cartão de missão sugere. Sem sinal da pessoa: as da casa (uma por
 * domínio). Com sinais (os títulos dos estudos dela): UMA chamada ao modelo curto, que diz o porquê citando o sinal
 * ("você estudou Solana"). Resposta ruim (menos de 3 válidas) ou erro: as da casa.
 */
import type { GenJson } from "@/lib/map/gatekeeper";

export type Sugestao = { tema: string; porque: string };

export const SUGESTOES_DA_CASA: Sugestao[] = [
  { tema: "API de pagamentos com Pix", porque: "Popular na Zaeon" },
  { tema: "Estação meteorológica com ESP32", porque: "Popular na Zaeon" },
  { tema: "Anatomia do crânio", porque: "Popular na Zaeon" },
  { tema: "Revisão sistemática sobre sono e memória", porque: "Popular na Zaeon" },
  { tema: "Horta comunitária no bairro", porque: "Popular na Zaeon" },
];

const SYSTEM = "Você sugere TEMAS de estudo em grupo para uma pessoa, a partir do que ela já estudou. " +
  "Dê de 3 a 5 temas novos (não repita os que ela já fez), cada um com o porquê em até 120 caracteres citando o que ela estudou " +
  '(ex.: "você estudou Solana"). Responda SOMENTE JSON: {"sugestoes":[{"tema":"...","porque":"..."}]}';

async function genPadrao(): Promise<GenJson> {
  const { gerarPapelJson } = await import("@/lib/llm/papeis");
  return async <T,>(system: string, user: string, opts?: { temperature?: number; timeoutMs?: number }) =>
    (await gerarPapelJson<T>("curto", { system, user, temperature: opts?.temperature, timeoutMs: opts?.timeoutMs ?? 10_000, ctx: { agentKey: "aura", surface: "estudos", userId: "estudo", phase: "estudo-sugestoes" } })).valor;
}

export async function sugerir(sinais: { estudos: string[] }, gen?: GenJson): Promise<Sugestao[]> {
  const estudos = sinais.estudos.map((t) => String(t ?? "").trim()).filter(Boolean).slice(0, 10);
  if (!estudos.length) return SUGESTOES_DA_CASA;
  try {
    const g = gen ?? (await genPadrao());
    const r = await g<{ sugestoes?: unknown }>(SYSTEM, `Estudos da pessoa:\n${estudos.map((t) => `- ${t.slice(0, 120)}`).join("\n")}`, { temperature: 0.7, timeoutMs: 10_000 });
    const lista = (Array.isArray(r?.sugestoes) ? r.sugestoes : [])
      .map((s: { tema?: unknown; porque?: unknown }) => ({ tema: typeof s?.tema === "string" ? s.tema.trim() : "", porque: typeof s?.porque === "string" ? s.porque.trim() : "" }))
      .filter((s) => s.tema.length >= 3 && s.tema.length <= 80 && s.porque.length > 0 && s.porque.length <= 120)
      .slice(0, 5);
    return lista.length >= 3 ? lista : SUGESTOES_DA_CASA;
  } catch { return SUGESTOES_DA_CASA; }
}
