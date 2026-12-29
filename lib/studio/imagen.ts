/**
 * Imagem didática do Studio (chat, estudo, prancha da cartolina, cenas do vídeo) — DESLIGADA.
 *
 * A Zaeon roda só com os modelos do servidor e o Claude (dez/2026), e nenhum deles desenha: os geradores de fora
 * (Hugging Face/FLUX, Gemini image, Imagen) saíram. Este módulo ficou como o ponto único que todo mundo consulta:
 * `imagenAvailable()` é sempre `false` e gerar devolve o motivo — quem chama já sabia lidar com "indisponível".
 * Voltar a ter imagem = plugar um gerador da casa AQUI, sem mexer em quem chama.
 */
export interface GeneratedImage {
  data: string; // base64
  mimeType: string; // image/png
}
export interface ImagenOptions { aspectRatio?: string }

/** O motivo que chega ao aluno (lib/studio/falhaArtefato o reconhece pela palavra "desligada"). */
export const IMAGEM_DESLIGADA = "a geração de imagem está desligada";

/** Não há gerador de imagem ligado. */
export function imagenAvailable(): boolean {
  return false;
}

/** Devolve sempre o motivo (a geração está desligada); nunca chama a rede. */
export async function generateImageResult(
  prompt: string,
  _opts?: ImagenOptions,
  _timeoutMs = 60_000,
): Promise<{ image: GeneratedImage } | { error: string }> {
  if (!(prompt || "").trim()) return { error: "prompt vazio" };
  return { error: IMAGEM_DESLIGADA };
}

/** Sempre null (a geração está desligada). */
export async function generateImage(prompt: string, opts?: ImagenOptions, timeoutMs = 60_000): Promise<GeneratedImage | null> {
  const r = await generateImageResult(prompt, opts, timeoutMs);
  return "image" in r ? r.image : null;
}
