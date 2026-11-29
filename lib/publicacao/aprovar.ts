/**
 * lib/publicacao/aprovar.ts — o que acontece quando o exame é APROVADO: publicar com selo (lib/publicacao/publicar,
 * Task 6). Ponte separada pra rota de mensagem não importar o resto da publicação.
 */
import type { ExameRow } from "./responder";

export async function aoAprovarExame(_exame: ExameRow): Promise<{ slug: string } | null> {
  return null; // Task 6 liga a publicação com selo aqui
}
