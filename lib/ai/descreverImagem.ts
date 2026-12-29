/**
 * lib/ai/descreverImagem.ts — o MOTOR de "be my eyes": dá ao agente a capacidade de OLHAR uma
 * imagem e descrevê-la / responder sobre ela. Server-only.
 *
 * Dez/2026: quem olha é o CLAUDE, pelo envelope (lib/llm/envelope) — a imagem vai como anexo do pedido.
 * Saíram o router do Hugging Face e o Vertex multimodal. Sem gateway não há visão (`visaoDisponivel` = false),
 * e quem chama já trata isso (a imagem segue sem descrição, com aviso).
 */
import { gatewayLigado } from "@/lib/llm/usage";
import { MODELO_PADRAO, MODELO_RAPIDO } from "@/lib/llm/modelos";

export type ImagemParaVisao = { dataB64: string; mime: string };
export type VisaoOut = { ok: true; texto: string } | { ok: false; erro: string };

/** Uma chamada multimodal: recebe system + parts (inlineData + text) e devolve o texto cru. */
export type GenMultimodal = (system: string, parts: unknown[]) => Promise<string>;

/** Os mimes de imagem que o Claude lê. Fora disto (HEIC/HEIF incluídos), recusa — não manda lixo pro modelo. */
export const MIMES_IMAGEM = ["image/png", "image/jpeg", "image/webp", "image/gif"];
/** Teto do base64 de uma imagem (~13,5 MB de arquivo). */
export const MAX_B64 = 18_000_000;

const SYSTEM_DESCREVER =
  "Você é os OLHOS do usuário (recurso de acessibilidade e descrição visual). Olhe a imagem e " +
  "responda à pergunta com precisão e objetividade, em PT-BR. Descreva o que ESTÁ na imagem — " +
  "texto legível, objetos, pessoas (sem identificar quem são), cenas, cores, layout, dados de " +
  "gráficos/tabelas. NÃO invente o que não dá para ver; se algo está ilegível ou cortado, diga. " +
  "Sem preâmbulo ('a imagem mostra…' é dispensável): vá direto ao que importa para a pergunta.";

/** A pergunta padrão quando o usuário só anexa a imagem sem dizer o que quer. */
export const PERGUNTA_PADRAO = "Descreva esta imagem.";

type Env = Record<string, string | undefined>;
const DESLIGADO = /^(0|off|false|nao|não|no)$/i;

/** Há visão disponível? = o gateway está ligado (o Claude lê imagem) e ninguém desligou com VISAO=0. */
export function visaoDisponivel(env: Env = process.env): boolean {
  const f = env.VISAO?.trim();
  return gatewayLigado(env) && !(f && DESLIGADO.test(f));
}

/** O modelo que olha: VISAO_MODELO > Claude padrão. `rapido` = quadro de câmera (resposta em 1–2 s importa mais). */
export function modeloDaVisao(o: { rapido?: boolean } = {}, env: Env = process.env): string {
  return env.VISAO_MODELO?.trim() || (o.rapido ? MODELO_RAPIDO : MODELO_PADRAO);
}

/**
 * Descreve uma imagem / responde uma pergunta sobre ela. NUNCA lança: erro vira `{ ok:false }`.
 * A `gen` default manda a imagem ao Claude pelo envelope; `o.rapido` usa o degrau rápido (câmera ao vivo).
 */
export async function descreverImagem(
  img: ImagemParaVisao,
  pergunta?: string,
  gen?: GenMultimodal,
  o: { rapido?: boolean } = {},
): Promise<VisaoOut> {
  const mime = String(img?.mime ?? "").trim().toLowerCase();
  const data = String(img?.dataB64 ?? "").trim();
  if (!MIMES_IMAGEM.includes(mime)) return { ok: false, erro: "mime_nao_imagem" };
  if (!data) return { ok: false, erro: "imagem_vazia" };
  if (data.length > MAX_B64) return { ok: false, erro: "imagem_grande_demais" };

  const q = String(pergunta ?? "").trim() || PERGUNTA_PADRAO;
  const parts = [{ inlineData: { data, mimeType: mime } }, { text: q }];
  try {
    const texto = String(await (gen ?? ((s, p) => genEnvelope(s, p, o)))(SYSTEM_DESCREVER, parts) ?? "").trim();
    return texto ? { ok: true, texto } : { ok: false, erro: "sem_resposta" };
  } catch (e: unknown) {
    return { ok: false, erro: `visao_falhou: ${(e as Error)?.message ?? e}` };
  }
}

type PartInline = { inlineData?: { data?: string; mimeType?: string }; text?: string };

/** A `gen` real: as partes (imagens + texto) viram um pedido com anexos ao Claude, pelo envelope. */
async function genEnvelope(system: string, parts: unknown[], o: { rapido?: boolean } = {}): Promise<string> {
  const { gerar } = await import("@/lib/llm/envelope");
  const ps = parts as PartInline[];
  const r = await gerar({
    system,
    user: ps.map((p) => (typeof p?.text === "string" ? p.text : "")).filter(Boolean).join("\n"),
    anexos: ps.flatMap((p) => (p?.inlineData?.data && p.inlineData.mimeType ? [{ tipo: "imagem" as const, mime: p.inlineData.mimeType, base64: p.inlineData.data }] : [])),
    model: modeloDaVisao(o), pensar: "minimal", maxOutputTokens: 2_400, timeoutMs: o.rapido ? 20_000 : 35_000,
    ctx: { agentKey: "aura", surface: "outro", phase: o.rapido ? "visao-camera" : "visao" },
  });
  return r.texto;
}
