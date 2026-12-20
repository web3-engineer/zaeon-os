/**
 * lib/ui/telaCheia.ts — #991 (achado 2): o Foco no celular vira tela cheia de verdade.
 *
 * O Chrome do Android esconde a barra da hora e os botões do sistema (◀ ○ ▢) quando o site pede tela cheia; um
 * deslize da borda os traz de volta. O pedido só vale dentro de um toque (o navegador recusa sem gesto) e o iPhone
 * não deixa site em tela cheia — aí nada acontece e o Foco segue como era.
 */

type DocTela = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => Promise<void> | void };
type ElTela = HTMLElement & { webkitRequestFullscreen?: (o?: unknown) => Promise<void> | void };

/** está em tela cheia agora? */
export function emTelaCheia(doc: Document = document): boolean {
  const d = doc as DocTela;
  return !!(d.fullscreenElement ?? d.webkitFullscreenElement);
}

/** pede tela cheia escondendo os botões do sistema; true = o navegador aceitou */
export async function pedirTelaCheia(doc: Document = document): Promise<boolean> {
  const el = doc.documentElement as ElTela;
  try {
    if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: "hide" });
    else if (el.webkitRequestFullscreen) await el.webkitRequestFullscreen();
    else return false;
    return emTelaCheia(doc);
  } catch {
    return false;
  }
}

/** sai da tela cheia (se estiver nela) */
export async function sairTelaCheia(doc: Document = document): Promise<void> {
  if (!emTelaCheia(doc)) return;
  const d = doc as DocTela;
  try {
    if (d.exitFullscreen) await d.exitFullscreen();
    else await d.webkitExitFullscreen?.();
  } catch { /* já saiu */ }
}

/** quanto tempo o "Sair do foco" fica à vista antes de sumir sozinho (como os controles do YouTube) */
export const SAIDA_FOCO_MS = 3000;
/** um toque até esta altura (px do topo) traz o "Sair do foco" de volta — o toque não é bloqueado */
export const TOPO_SAIDA_FOCO_PX = 48;
