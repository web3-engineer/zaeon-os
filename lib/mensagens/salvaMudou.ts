/**
 * lib/mensagens/salvaMudou.ts — #998 (item 5): a lista das "Salvas" e a conversa aberta contam uma à outra quando uma
 * mensagem é salva ou tirada (antes o 🔖 só sumia da bolha ao reabrir a conversa). Só nesta janela; nada vai ao servidor.
 */
const EV_SALVA = "zaeon:salva-mudou";
export type SalvaMudou = { id: string; salva: boolean };

export const avisarSalva = (d: SalvaMudou): void => { window.dispatchEvent(new CustomEvent<SalvaMudou>(EV_SALVA, { detail: d })); };
export function ouvirSalva(fn: (d: SalvaMudou) => void): () => void {
  const f = (e: Event) => fn((e as CustomEvent<SalvaMudou>).detail);
  window.addEventListener(EV_SALVA, f);
  return () => window.removeEventListener(EV_SALVA, f);
}
