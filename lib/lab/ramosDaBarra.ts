/**
 * #938 · As listas ("ramos") da barra lateral do Laboratório: a das conversas da Aura e a dos estudos.
 *
 * - COMPUTADOR: abre a lista do grupo em que o mouse está (passou o mouse, abriu). Uma por vez.
 * - CELULAR: não existe mouse — quem escolhe é a ABA: na Aura, só as conversas; nos Estudos, só os estudos.
 *   #1026: nas outras telas (Mensagens, Perfil…) nenhuma abre sozinha — a setinha ao lado de "Estudos" abre e fecha.
 *   Antes as duas abriam juntas na aba Aura e dividiam o espaço (~83 px cada): as conversas sumiam.
 *
 * E a ALTURA da lista aberta: ela usa o espaço que sobra na barra, mas nunca menos que um mínimo (senão mostrava
 * 2 linhas, ou nenhuma conversa). Quando o mínimo não cabe, a barra rola (#998: e SÓ ela — a lista abre inteira; com
 * dois scrolls, um dentro do outro, os itens e a barrinha saíam cortados) — os grupos não se espremem mais um por
 * cima do outro (o #936 deixava encolher, e o "Aura" ficava por baixo do "Sala de Estudos").
 */

/** Espera antes de FECHAR a lista quando o mouse sai: rolar a lista ou escorregar o mouse não a fecha.
 *  300–500 ms tiram a maioria das aberturas sem querer (Baymard, "dropdown menu flickering"). */
export const ESPERA_FECHAR_MS = 300;

/** Altura mínima da lista aberta. No celular é maior: lá a lista é o motivo de abrir o Menu. */
export const RAMO_MINIMO = { computador: 160, celular: 300 } as const;
/** Teto da lista aberta (como antes: min(46vh, 420px) — o 420). */
export const RAMO_TETO = 420;

/** Altura da lista aberta, dado o espaço livre na barra (px). */
export function alturaDoRamo(livre: number, celular: boolean): number {
  const minimo = celular ? RAMO_MINIMO.celular : RAMO_MINIMO.computador;
  return Math.min(RAMO_TETO, Math.max(minimo, Math.floor(Number.isFinite(livre) ? livre : 0)));
}

/** #998 (item 8): o teto da lista aberta em CSS. Nem o mínimo cabe → "none": ela abre inteira e quem rola é a barra. */
export function tetoDoRamo(livre: number, celular: boolean): string {
  return livre < (celular ? RAMO_MINIMO.celular : RAMO_MINIMO.computador) ? "none" : `${alturaDoRamo(livre, celular)}px`;
}

export type GrupoDaBarra = "aura" | "sala" | "pesquisa";

export interface EstadoDosRamos {
  celular: boolean;
  /** a barra está aberta (computador: mouse em cima; celular: a gaveta do Menu) */
  sidebarAberta: boolean;
  activeTab: string;
  abaEstudos: string;
  /** o agente está na tela de chat (não na IDE) */
  telaChat: boolean;
  /** a lista de estudos existe fora da Sala (#934, flag do estudo) */
  estudoArtefato: boolean | null | undefined;
  /** computador: o grupo em que o mouse (ou o foco de teclado) está */
  emFoco: GrupoDaBarra | null;
  /** #1026 (item 6) — celular: o que a pessoa escolheu na setinha dos Estudos (null = ainda não tocou nela) */
  estudosNaSetinha?: boolean | null;
}

/** a lista dos estudos existe nesta tela? (sem isto não há o que a setinha abrir) */
export const podeTerEstudos = (e: Pick<EstadoDosRamos, "sidebarAberta" | "estudoArtefato" | "activeTab" | "abaEstudos">): boolean =>
  e.sidebarAberta && (e.estudoArtefato === true || (e.activeTab === "sala-de-estudos" && e.abaEstudos === "feed"));

/** Quais listas ficam abertas. Nunca as duas ao mesmo tempo. */
export function ramosAbertos(e: EstadoDosRamos): { aura: boolean; sala: boolean; pesquisa: boolean } {
  const naAura = e.activeTab === "sala-de-estudos" && e.telaChat;
  const auraPode = e.sidebarAberta && naAura;
  const salaPode = podeTerEstudos(e);
  const pesquisaPode = e.sidebarAberta && e.activeTab === "pesquisa";
  if (e.celular) {
    // uma lista por vez: na aba Pesquisa, a lista da Pesquisa (a dos estudos fecha, mesmo com a flag do estudo)
    // #1026: os estudos só abrem sozinhos nos Estudos; a setinha vale mais que a aba (e fecha a outra lista)
    const nosEstudos = e.activeTab === "sala-de-estudos" && e.abaEstudos === "feed";
    const sala = salaPode && (e.estudosNaSetinha ?? nosEstudos);
    return { aura: auraPode && e.abaEstudos === "meus-estudos" && !sala, sala, pesquisa: pesquisaPode && !sala };
  }
  return {
    aura: auraPode && e.emFoco === "aura",
    sala: salaPode && e.emFoco === "sala",
    pesquisa: pesquisaPode && e.emFoco === "pesquisa",
  };
}
