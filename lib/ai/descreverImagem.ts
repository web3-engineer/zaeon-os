/**
 * lib/ai/descreverImagem.ts — o MOTOR de "be my eyes": dá ao agente a capacidade de OLHAR uma
 * imagem e descrevê-la / responder sobre ela. Server-only.
 *
 * #499 Parte 4 (#883 Parte 4): suporta visão via Hugging Face Router (`HF_TOKEN`, modelo
 * configurável em `VISAO_HF_MODELOS` / `VISAO_HF_MODELO`, padrão `Qwen/Qwen2.5-VL-72B-Instruct`),
 * tentando o HF primeiro e caindo pro Vertex multimodal só se houver credencial e o HF não servir.
 */
import { GEMINI_MODEL_FLASH } from "@/lib/ai/model";
import { HF_ROUTER_URL } from "@/lib/llm/reservaHf";

export type ImagemParaVisao = { dataB64: string; mime: string };
export type VisaoOut = { ok: true; texto: string } | { ok: false; erro: string };

/** Uma chamada multimodal: recebe system + parts (inlineData + text) e devolve o texto cru. */
export type GenMultimodal = (system: string, parts: unknown[]) => Promise<string>;

/** Os mimes de imagem que o Gemini Vision lê. Fora disto, recusa — não manda lixo pro modelo. */
export const MIMES_IMAGEM = ["image/png", "image/jpeg", "image/webp", "image/gif", "image/heic", "image/heif"];
/** Teto do base64 inline — o mesmo ~13,5 MB que a rota legada usa pro inline do Vertex. */
export const MAX_B64 = 18_000_000;

const SYSTEM_DESCREVER =
  "Você é os OLHOS do usuário (recurso de acessibilidade e descrição visual). Olhe a imagem e " +
  "responda à pergunta com precisão e objetividade, em PT-BR. Descreva o que ESTÁ na imagem — " +
  "texto legível, objetos, pessoas (sem identificar quem são), cenas, cores, layout, dados de " +
  "gráficos/tabelas. NÃO invente o que não dá para ver; se algo está ilegível ou cortado, diga. " +
  "Sem preâmbulo ('a imagem mostra…' é dispensável): vá direto ao que importa para a pergunta.";

/** A pergunta padrão quando o usuário só anexa a imagem sem dizer o que quer. */
export const PERGUNTA_PADRAO = "Descreva esta imagem.";

export const VISAO_HF_PADRAO = ["Qwen/Qwen2.5-VL-72B-Instruct"] as const;
const DESLIGADO = /^(0|off|false|nao|não|no)$/i;
type Env = Record<string, string | undefined>;

/** `VISAO_PROVEDOR=vertex`: as páginas NÃO vão pro Hugging Face. */
const soVertex = (env: Env) => /^(vertex|google)$/i.test(env.VISAO_PROVEDOR?.trim() ?? "");

/** Visão pelo Hugging Face está habilitada? */
export function visaoHfLigada(env: Env = process.env): boolean {
  if (!env.HF_TOKEN?.trim() || soVertex(env)) return false;
  const f = env.VISAO_HF?.trim();
  return !(f && DESLIGADO.test(f));
}

/** Lista ordenada de modelos VLM do HF (VISAO_HF_MODELOS > VISAO_HF_MODELO > padrão). */
export function modelosVisaoHf(env: Env = process.env): string[] {
  const bruto = env.VISAO_HF_MODELOS ?? env.VISAO_HF_MODELO ?? "";
  const lista = bruto.split(",").map((s) => s.trim()).filter(Boolean);
  return lista.length ? lista : [...VISAO_HF_PADRAO];
}

export function visaoVertexDisponivel(env: Env = process.env): boolean {
  return !!(env.GOOGLE_CREDENTIALS?.trim() || (env.GOOGLE_PROJECT_ID?.trim() && env.GOOGLE_CLIENT_EMAIL?.trim() && env.GOOGLE_PRIVATE_KEY?.trim()));
}

/** Há visão disponível (Hugging Face `HF_TOKEN` OU credencial Vertex)? */
export function visaoDisponivel(env: Env = process.env): boolean {
  return visaoHfLigada(env) || visaoVertexDisponivel(env);
}

/**
 * Descreve uma imagem / responde uma pergunta sobre ela. NUNCA lança: erro vira `{ ok:false }`.
 * A `gen` default tenta HF Vision (`HF_TOKEN`) primeiro e cai pro Vertex se disponível.
 */
export async function descreverImagem(
  img: ImagemParaVisao,
  pergunta?: string,
  gen: GenMultimodal = genPadraoMultimodal,
): Promise<VisaoOut> {
  const mime = String(img?.mime ?? "").trim().toLowerCase();
  const data = String(img?.dataB64 ?? "").trim();
  if (!MIMES_IMAGEM.includes(mime)) return { ok: false, erro: "mime_nao_imagem" };
  if (!data) return { ok: false, erro: "imagem_vazia" };
  if (data.length > MAX_B64) return { ok: false, erro: "imagem_grande_demais" };

  const q = String(pergunta ?? "").trim() || PERGUNTA_PADRAO;
  const parts = [{ inlineData: { data, mimeType: mime } }, { text: q }];
  try {
    const texto = String(await gen(SYSTEM_DESCREVER, parts) ?? "").trim();
    return texto ? { ok: true, texto } : { ok: false, erro: "sem_resposta" };
  } catch (e: unknown) {
    return { ok: false, erro: `visao_falhou: ${(e as Error)?.message ?? e}` };
  }
}

type PartInline = { inlineData?: { data?: string; mimeType?: string }; text?: string };

/** Chamada VLM pelo router OpenAI-compatível do Hugging Face (`image_url` base64 + `text`). */
export async function genHfMultimodal(
  system: string,
  parts: unknown[],
  deps: { env?: Env; fetch?: typeof fetch; timeoutMs?: number } = {},
): Promise<string> {
  const env = deps.env ?? process.env;
  const token = env.HF_TOKEN?.trim();
  if (!token) throw new Error("visao_hf_sem_token");
  const fetcher = deps.fetch ?? fetch;
  const timeoutMs = deps.timeoutMs ?? 35_000;

  const content = (parts as PartInline[])
    .map((p) => {
      if (p?.inlineData?.data && p.inlineData.mimeType) {
        return {
          type: "image_url",
          image_url: { url: `data:${p.inlineData.mimeType};base64,${p.inlineData.data}` },
        };
      }
      if (typeof p?.text === "string" && p.text.trim()) {
        return { type: "text", text: p.text };
      }
      return null;
    })
    .filter(Boolean);

  let ultimoErro: unknown = new Error("visao_hf_sem_modelos");
  for (const model of modelosVisaoHf(env)) {
    try {
      const r = await fetcher(`${HF_ROUTER_URL}/v1/chat/completions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          temperature: 0.2,
          max_tokens: 1200,
          messages: [
            { role: "system", content: system },
            { role: "user", content },
          ],
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!r.ok) {
        const corpo = await r.text().catch(() => "");
        throw new Error(`visao_hf_http_${r.status}${corpo ? `: ${corpo.slice(0, 160)}` : ""}`);
      }
      const json = (await r.json()) as { choices?: Array<{ message?: { content?: unknown } }> };
      const msg = json?.choices?.[0]?.message?.content;
      const texto = typeof msg === "string"
        ? msg.trim()
        : Array.isArray(msg)
          ? msg.map((c: { text?: string }) => (typeof c?.text === "string" ? c.text : "")).join("").trim()
          : "";
      if (texto) return texto;
      ultimoErro = new Error("visao_hf_resposta_vazia");
    } catch (e) {
      ultimoErro = e;
    }
  }
  throw ultimoErro;
}

async function genPadraoMultimodal(system: string, parts: unknown[]): Promise<string> {
  if (visaoHfLigada()) {
    try {
      return await genHfMultimodal(system, parts);
    } catch (e) {
      if (!visaoVertexDisponivel()) throw e;
    }
  }
  return genVertexMultimodal(system, parts);
}

/** A `gen` real: Vertex multimodal, montado como a rota legada do chat (mesmas credenciais, mesmo Flash). */
async function genVertexMultimodal(system: string, parts: unknown[]): Promise<string> {
  const { VertexAI } = await import("@google-cloud/vertexai");
  const { vertexCredentials, vertexTextClientOpts } = await import("@/lib/ai/vertex-credentials");
  const { project, client_email, private_key } = vertexCredentials();
  const vertexAI = new VertexAI({
    project,
    ...vertexTextClientOpts(),
    googleAuthOptions: { credentials: { client_email, private_key } },
  });
  const model = vertexAI.getGenerativeModel({
    model: GEMINI_MODEL_FLASH,
    generationConfig: { temperature: 0.3 },
    systemInstruction: { role: "system", parts: [{ text: system }] },
  });
  const res = await model.generateContent({ contents: [{ role: "user", parts: parts as never }] });
  const ps = res?.response?.candidates?.[0]?.content?.parts ?? [];
  return ps.map((p: { text?: string }) => (typeof p.text === "string" ? p.text : "")).join("").trim();
}
