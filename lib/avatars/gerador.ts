/**
 * lib/avatars/gerador.ts — o gerador de imagem dos avatares (server-only) — DESLIGADO.
 *
 * O estúdio de avatar desenhava com o Gemini image (Vertex). Com a Zaeon só nos modelos da casa e no Claude
 * (dez/2026), não há quem desenhe: `geradorDeAvatarDisponivel()` é `false` e gerar lança o motivo. Os avatares já
 * aprovados continuam no banco e em public/avatars — só a CRIAÇÃO de quadros novos parou.
 * Voltar a gerar = plugar um gerador da casa aqui (mesma assinatura), sem mexer no pipeline.
 */
export const AVATAR_DESLIGADO = "A geração de avatar está desligada: não há gerador de imagem ligado.";

export function geradorDeAvatarDisponivel(): boolean {
  return false;
}

/** Texto (+ imagem opcional, pra edição) → 1 imagem. Hoje: sempre lança `AVATAR_DESLIGADO`. */
export async function gerarImagemAvatar(_prompt: string, _imagem?: { data: Buffer; mimeType: string }): Promise<Buffer> {
  throw new Error(AVATAR_DESLIGADO);
}
