/**
 * lib/canal/wire.ts — nomes de canal/evento Pusher + tipo de mensagem no fio. PURO e isomórfico
 * (o cliente importa daqui; `realtime.ts` reexporta e adiciona o publish server-side).
 */
export const EV_MENSAGEM = "mensagem";
export const EV_DIGITANDO = "agente-digitando";
/** a agenda do canal mudou (payload { canalId }): quem está com a bandeja aberta recarrega. */
export const EV_AGENDA = "agenda";
/** #423: uma PESSOA está digitando (payload { userId, nome }). Passageiro: não grava nada. */
export const EV_HUMANO_DIGITANDO = "humano-digitando";

/**
 * #468: as mensagens vão por canal PRIVADO (`private-canal-<id>`): o Pusher só deixa assinar quem a nossa rota
 * /api/canal/pusher-auth autoriza (quem pode ler o canal). Antes era `canal-<id>`, público: quem soubesse o id
 * ouvia as mensagens (até das conversas privadas) sem login.
 */
export const canalChannel = (canalId: string) => `private-canal-${canalId}`;
export const presenceChannel = (canalId: string) => `presence-canal-${canalId}`;
/** `presence-canal-<id>` → id (null se não é um canal de presença nosso). */
export function canalIdDePresence(channelName: string): string | null {
  const m = /^presence-canal-([a-f0-9]{24})$/i.exec(channelName || "");
  return m ? m[1]! : null;
}
/** #468: `private-canal-<id>` → id (null se não é o canal privado de mensagens de um escritório). */
export function canalIdDePrivado(channelName: string): string | null {
  const m = /^private-canal-([a-f0-9]{24})$/i.exec(channelName || "");
  return m ? m[1]! : null;
}
/** #468: alguém foi tirado do escritório (payload { userId }) — a tela DELA para de ouvir o canal na hora. */
export const EV_REMOVIDO = "membro-removido";
/** Mensagens (P1): alguém leu a conversa privada (payload { userId, lidoAte ISO }) → os ✓✓ do outro lado acendem. */
export const EV_LIDA = "lida";

export type MensagemWire = {
  id: string;
  canalId: string;
  /** "sistema" (#423) = linha de aviso do canal, ex.: "Martinez entrou no escritório" (autorId = quem entrou). */
  autorTipo: "humano" | "agente" | "sistema";
  autorId: string;
  texto: string;
  mencoes: string[];
  createdAt: string;
  /** identidade pra UI não precisar resolver: nome + avatar do autor. */
  autorNome?: string | null;
  autorAvatar?: string | null;
  /** #978 PR 2: esta é uma resposta — o trecho da mensagem respondida (apagada = "Mensagem apagada") */
  respondeA?: { id: string; /** #983 PR 2: quem escreveu (a citação de uma mensagem minha mostra "Você") */ autorId?: string; autorNome: string; texto: string; apagada?: boolean; /** #1026 (item 3): a 1ª foto da mensagem respondida (a miniatura) */ foto?: string } | null;
  /** #978 PR 2: reações, na ordem de lib/mensagens/acoes REACOES (quem = userIds) */
  reacoes?: { emoji: string; quem: string[] }[];
  /** #978 PR 2: a autora editou */
  editada?: boolean;
  /** #978 PR 2: apagada para todos — texto vazio, a tela mostra "Mensagem apagada" */
  apagada?: boolean;
  /** #991 PR 2 (item 7): EU salvei esta mensagem — vem só na resposta de quem pede (o aviso ao vivo não leva) */
  salva?: boolean;
  /** #991 PR 2 (item 8): as PESSOAS marcadas com @ (userIds) */
  mencionados?: string[];
  /** #991 PR 2 (item 9): enquete — cada opção com quem votou nela (um voto por pessoa, dá para trocar) */
  enquete?: EnqueteWire;
  /** #991 PR 2 (item 13): arquivos anexados (abrem por /api/canal/<canalId>/anexo/<id>) */
  anexos?: AnexoWire[];
};
export type EnqueteWire = { pergunta: string; opcoes: { texto: string; quem: string[] }[] };
/** #998 PR 2 (item 9): `tipo` "foto" = imagem (com a largura e a altura, para o lugar dela já ficar guardado); sem `tipo` = PDF */
export type AnexoWire = { id: string; nome: string; bytes: number; paginas?: number | null; tipo?: "foto"; largura?: number; altura?: number; /** #1026 (item 8): a foto bem pequenina (data:), que aparece desfocada até a de verdade chegar */ mini?: string };
/** #998 PR 2 (item 11): a mensagem fixada no topo — vale para todos da conversa */
export type FixadaWire = { id: string; texto: string; autorNome: string; porId: string | null; porNome: string };
/** #998 PR 2 (item 11): fixaram ou desafixaram uma mensagem (payload { fixada: FixadaWire | null }) */
export const EV_FIXADA = "fixada";
/** #991 PR 2 (item 13): o endereço do PDF anexado (`baixar`: vem como download, não abre no navegador) */
export const urlDoAnexo = (canalId: string, anexoId: string, baixar = false) => `/api/canal/${canalId}/anexo/${anexoId}${baixar ? "?baixar=1" : ""}`;
/** #978 PR 2: uma mensagem mudou (editada, apagada para todos, reação) — payload: a MensagemWire nova inteira */
export const EV_MENSAGEM_MUDOU = "mensagem-mudou";
