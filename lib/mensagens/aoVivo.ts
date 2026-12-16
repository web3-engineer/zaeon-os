/**
 * lib/mensagens/aoVivo.ts — #978 PR 2 (item 13): "chegou mensagem para você", ao vivo. PURO (serve à tela e ao servidor).
 *
 * A conversa ABERTA já recebe pelo canal dela (private-canal-<id>). Mas a lista só perguntava a cada 20 s e o selo da
 * barra lateral a cada 60 s: quem estava em outra conversa levava até 1 minuto para saber. Agora, quando uma mensagem
 * é gravada, o servidor avisa cada pessoa da conversa num canal só dela (private-mensagens-<userId>) e a lista e o
 * selo perguntam de novo na hora. Os intervalos continuam de reserva, para quando o Pusher cair.
 *
 * O aviso só leva o id da conversa (nada do texto): quem quer ver a mensagem pergunta à rota, que confere a permissão.
 */
export const EV_CHEGOU = "chegou";
/** na janela: o selo ouviu "chegou" → a lista das Mensagens (se estiver aberta) recarrega */
export const EV_CHEGOU_JANELA = "zaeon:mensagem-chegou";

/** o canal privado de cada pessoa (só ela entra: /api/canal/pusher-auth confere) */
export const canalDaPessoa = (userId: string) => `private-mensagens-${userId}`;

export function userIdDoCanalDaPessoa(nome: string): string | null {
  const m = /^private-mensagens-([a-f0-9]{24})$/i.exec(nome || "");
  return m ? m[1]! : null;
}

/** quem recebe o aviso: o dono, os membros e o outro lado da conversa privada — sem repetir e sem quem escreveu */
export function quemAvisar(c: { ownerId: string; membros?: readonly string[] | null; dmCom?: string | null }, autorId: string | null): string[] {
  const todos = [c.ownerId, ...(c.membros ?? []), ...(c.dmCom ? [c.dmCom] : [])];
  return [...new Set(todos)].filter((id) => /^[a-f0-9]{24}$/i.test(id) && id !== autorId);
}
