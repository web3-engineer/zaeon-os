/**
 * lib/voice/sintetizar.ts — a voz da Zaeon, só com o motor da casa (server-only).
 *
 * Um ponto só para todo lugar que fala (voz da Aura, podcast, narração da aula, vídeo do Studio, vídeo-doc), e um
 * provedor só: o voice-engine (`VOICE_ENGINE_URL`, container `zaeon_voice`) — Kokoro em português, com o Piper dentro
 * dele de reserva. O Hugging Face e o Gemini-TTS saíram: nenhum texto de aluno vai a serviço de fora para virar voz.
 *
 * Sai SEMPRE `{ audio_base64, mime: "audio/wav", provedor: "local" }` no formato único da casa (24 kHz, mono,
 * 16-bit): o podcast e o vídeo juntam pedaços. Texto longo é dividido em trechos por frase (um pedido por trecho) e
 * os WAVs são juntados — o motor roda em CPU, e um pedido curto cabe no prazo.
 * Motor fora do ar ou sem tempo → lança "voz indisponível (…motivo…)", que o Studio mostra como "fora do ar".
 */
import { concatWav, normalizarWav } from "@/lib/studio/wav";

export type ProvedorVoz = "local";
export interface VozSintetizada { audio_base64: string; mime: "audio/wav"; provedor: ProvedorVoz }
export type VozLocal = "aura-f" | "aura-m";

/** O catálogo que a tela mostra (GET /api/ai/voices): as duas vozes do Kokoro em português. */
export const VOZES_LOCAIS = [
  { id: "aura-f", label: "Aura (feminina, pt-BR)", gender: "f", lang: "pt-BR" },
  { id: "aura-m", label: "Áureo (masculina, pt-BR)", gender: "m", lang: "pt-BR" },
] as const;
export const VOZ_PADRAO: VozLocal = "aura-f";

/** Teto de um trecho de texto: o Kokoro lê bem frases curtas, e um trecho que falha perde pouco. */
export const TRECHO_MAX = 450;

/** Ids e nomes masculinos que o app ainda manda (catálogos antigos do Gemini-TTS e do Kokoro do fal). */
const MASCULINAS = new Set(["aura-m", "natural-br", "charon", "puck", "fenrir", "orus", "pm_alex", "pm_santa", "m"]);

/**
 * A voz do motor para a voz pedida. Ids antigos guardados no navegador ("leda", "Charon", "pm_santa"…) continuam
 * valendo: masculina conhecida → "aura-m"; qualquer outra (ou vazio) → "aura-f", a voz padrão da Zaeon.
 */
export function vozDoVoiceEngine(voz: string | undefined): VozLocal {
  return MASCULINAS.has((voz || "").trim().toLowerCase()) ? "aura-m" : "aura-f";
}

/** Texto → trechos de até `max` caracteres, cortando em fim de frase (ou de vírgula/espaço, se a frase for enorme). */
export function dividirTexto(texto: string, max = TRECHO_MAX): string[] {
  const limpo = (texto || "").replace(/\s+/g, " ").trim();
  if (!limpo) return [];
  if (limpo.length <= max) return [limpo];
  const frases = limpo.match(/[^.!?…]+[.!?…]+["')\]]*\s*|[^.!?…]+$/g) ?? [limpo];
  const out: string[] = [];
  let atual = "";
  const empurrar = (s: string) => { if (s.trim()) out.push(s.trim()); };
  for (const f of frases) {
    if ((atual + f).length <= max) { atual += f; continue; }
    empurrar(atual);
    atual = "";
    if (f.length <= max) { atual = f; continue; }
    // frase maior que o teto: corta em vírgula/espaço
    let resto = f.trim();
    while (resto.length > max) {
      const corte = Math.max(resto.lastIndexOf(", ", max), resto.lastIndexOf(" ", max));
      const i = corte > max / 3 ? corte + 1 : max;
      empurrar(resto.slice(0, i));
      resto = resto.slice(i).trim();
    }
    atual = resto ? `${resto} ` : "";
  }
  empurrar(atual);
  return out;
}

type Deps = { motor: (texto: string, voz: VozLocal, timeoutMs: number) => Promise<Buffer | null> };

const VOICE_URL = () => process.env.VOICE_ENGINE_URL ?? "http://localhost:8004";

/** O voice-engine (Kokoro, com o Piper dentro de reserva). Sem o container (dev local), falha rápido. */
async function motorReal(texto: string, voz: VozLocal, timeoutMs: number): Promise<Buffer | null> {
  const res = await fetch(`${VOICE_URL()}/synthesize`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: texto, voice: voz }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`motor de voz ${res.status}`);
  const data = (await res.json().catch(() => null)) as { audio_base64?: string } | null;
  return data?.audio_base64 ? Buffer.from(data.audio_base64, "base64") : null;
}

const depsReais: Deps = { motor: motorReal };

function curto(e: unknown): string {
  const nome = (e as Error)?.name;
  if (nome === "TimeoutError" || nome === "AbortError") return "demorou demais";
  return String((e as Error)?.message || e).replace(/\s+/g, " ").slice(0, 200);
}

/**
 * Sintetiza `texto` com a voz pedida. `timeoutMs` é o prazo do pedido INTEIRO, dividido entre os trechos. Um trecho
 * que falha derruba o pedido: áudio com buraco no meio é pior que o aviso de "fora do ar".
 */
export async function sintetizarVoz(texto: string, voz?: string, timeoutMs = 30_000, deps: Deps = depsReais): Promise<VozSintetizada> {
  const trechos = dividirTexto(texto);
  if (!trechos.length) throw new Error("texto vazio");
  const vozLocal = vozDoVoiceEngine(voz);
  const fim = Date.now() + timeoutMs;
  const wavs: Buffer[] = [];
  const falhar = (motivo: string): never => {
    console.warn("[voz] o motor local não respondeu:", motivo);
    throw new Error(`voz indisponível (${motivo})`.slice(0, 500));
  };
  for (const [i, trecho] of trechos.entries()) {
    const resta = fim - Date.now();
    if (resta < 1_000) falhar(`sem tempo no trecho ${i + 1} de ${trechos.length}`);
    let wav: Buffer | null = null;
    try {
      const bruto = await deps.motor(trecho, vozLocal, resta);
      wav = bruto ? normalizarWav(bruto) : null;
    } catch (e) { falhar(`motor local: ${curto(e)}`); }
    if (!wav) falhar("motor local: sem áudio");
    wavs.push(wav!);
  }
  const final = wavs.length === 1 ? wavs[0]! : concatWav(wavs);
  return { audio_base64: final.toString("base64"), mime: "audio/wav", provedor: "local" };
}
