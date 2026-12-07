/**
 * lib/chat/conversasNav.ts — a sidebar principal pedindo coisas ao chat de uma sala.
 *
 * Na sidebar cada sala é um nó com as SUAS conversas embaixo (Sala de Estudos → nova conversa +
 * conversas; Sala de Pesquisa → nova pesquisa + conversas). Clicar numa conversa da OUTRA sala
 * troca de sala e abre aquela conversa — mas o chat dela pode nem estar montado ainda. Então o
 * pedido vai pelos dois caminhos: evento (chat montado reage na hora) e um bilhete no
 * localStorage (chat que monta depois lê e apaga).
 */
export type SalaChat = "estudos" | "pesquisa";
export type PedidoConversa = { sala: SalaChat; id?: string; nova?: boolean };

export const EVT_PEDIDO_CONVERSA = "zaeon:conversa:pedido";
/** A Sala de Estudos volta a mostrar a CONVERSA (sai de "Meus Estudos"/"Estudos") — StudyRoomContent escuta. */
export const EVT_ESTUDOS_CHAT = "zaeon:estudos:chat";
const chave = (sala: SalaChat) => `zaeon.conversa.pedido.${sala}`;

export function pedirConversa(p: PedidoConversa): void {
  try { localStorage.setItem(chave(p.sala), JSON.stringify(p)); } catch { /* ignore */ }
  window.dispatchEvent(new CustomEvent<PedidoConversa>(EVT_PEDIDO_CONVERSA, { detail: p }));
}

/** O chat atendeu (ou leu ao montar): apaga o bilhete pra não reabrir no próximo carregamento. */
export function consumirPedido(sala: SalaChat): PedidoConversa | null {
  try {
    const v = localStorage.getItem(chave(sala));
    if (!v) return null;
    localStorage.removeItem(chave(sala));
    const p = JSON.parse(v);
    return p && p.sala === sala ? p : null;
  } catch { return null; }
}

/**
 * As sub-abas da Sala de Estudos moram na SIDEBAR (sob "Sala de Estudos": as conversas, "Meus Estudos" e, por último,
 * "Estudos") — não há mais pills no topo. A sala ANUNCIA a aba dela (a sidebar destaca) e a sidebar PEDE uma aba
 * (evento pra sala montada + bilhete pra sala que ainda vai montar). `meus-estudos` = a conversa.
 */
export type AbaEstudos = "meus-estudos" | "feed" | "community";
/** o que a sala ANUNCIA: uma das abas da sidebar, ou `outra` (Literatura, um curso…) — #824: sem isso, sair da vitrine
 *  pra Literatura deixava o laboratório achando que a vitrine seguia aberta */
export type AbaEstudosAnunciada = AbaEstudos | "outra";
export const EVT_ESTUDOS_ABA = "zaeon:estudos:aba";
export const EVT_ESTUDOS_IR = "zaeon:estudos:ir";
const CHAVE_ABA = "zaeon.estudos.aba.pedido";
let abaAtual: AbaEstudosAnunciada = "meus-estudos";

/** A sala diz em que aba está (e a sidebar, que monta antes ou depois, lê com `abaEstudosAtual`). */
export function anunciarAbaEstudos(aba: AbaEstudosAnunciada): void {
  abaAtual = aba;
  window.dispatchEvent(new CustomEvent<AbaEstudosAnunciada>(EVT_ESTUDOS_ABA, { detail: aba }));
}
export const abaEstudosAtual = (): AbaEstudosAnunciada => abaAtual;

export function irPraAbaEstudos(aba: AbaEstudos): void {
  try { localStorage.setItem(CHAVE_ABA, aba); } catch { /* ignore */ }
  window.dispatchEvent(new CustomEvent<AbaEstudos>(EVT_ESTUDOS_IR, { detail: aba }));
}

/**
 * O cartão "Abrir o estudo" do chat (e o "Virar estudo" da sidebar): avisa a Sala de Estudos qual estudo abrir e leva
 * pra aba dos estudos. A sala pode ainda nem estar montada (ela só monta com a aba): o pedido fica guardado até ela ler
 * (`consumirEstudoPedido`).
 */
export const EVT_ABRIR_ESTUDO_ARTEFATO = "zaeon:estudo-artefato:abrir";
let estudoPedido: string | null = null;
export function abrirEstudo(estudoId: string): void {
  estudoPedido = estudoId;
  boardPedido = null;   // #934: o pedido mais novo vence (um board pedido antes não abre depois)
  window.dispatchEvent(new CustomEvent(EVT_ABRIR_ESTUDO_ARTEFATO, { detail: { estudoId } }));
  irPraAbaEstudos("feed");
}
/** a sala atendeu (ou leu ao montar): o id pedido, e apaga */
export function consumirEstudoPedido(): string | null {
  const id = estudoPedido;
  estudoPedido = null;
  return id;
}

/**
 * #934: um BOARD de estudos pela sidebar ("Em grupo"): avisa a Sala de Estudos qual board abrir e leva pra aba dos
 * estudos. `null` = o meu board (o servidor cria na primeira vez). Como no `abrirEstudo`, a sala pode ainda não estar
 * montada: o pedido fica guardado até ela ler (`consumirBoardPedido`).
 */
export const EVT_ABRIR_BOARD = "zaeon:estudos-board:abrir";
let boardPedido: { id: string | null } | null = null;
export function abrirBoard(boardId: string | null): void {
  boardPedido = { id: boardId };
  estudoPedido = null;   // o pedido mais novo vence (um estudo pedido antes não abre depois)
  window.dispatchEvent(new CustomEvent(EVT_ABRIR_BOARD, { detail: { boardId } }));
  irPraAbaEstudos("feed");
}
/** a sala atendeu (ou leu ao montar): o pedido (`{ id }`, com `id: null` = o meu board), e apaga */
export function consumirBoardPedido(): { id: string | null } | null {
  const p = boardPedido;
  boardPedido = null;
  return p;
}

/**
 * #845: no celular a faixa "Biblioteca" saiu da conversa (ficava entre a caixa e o teclado) e virou um item do Menu.
 * O pedido fica guardado até a conversa atender — ela pode ainda nem estar montada quando o Menu é tocado.
 */
export const EVT_ABRIR_BIBLIOTECA = "zaeon:estudos:biblioteca";
let bibliotecaPedida = false;
export function abrirBiblioteca(): void {
  bibliotecaPedida = true;
  window.dispatchEvent(new Event(EVT_ABRIR_BIBLIOTECA));
}
/** a conversa atende: `true` se havia pedido (e apaga) */
export function consumirPedidoBiblioteca(): boolean {
  const havia = bibliotecaPedida;
  bibliotecaPedida = false;
  return havia;
}

/** A sala atendeu o pedido (ou o leu ao montar): apaga o bilhete. */
export function consumirAbaEstudos(): AbaEstudos | null {
  try {
    const v = localStorage.getItem(CHAVE_ABA);
    if (!v) return null;
    localStorage.removeItem(CHAVE_ABA);
    return v === "meus-estudos" || v === "feed" || v === "community" ? v : null;
  } catch { return null; }
}
