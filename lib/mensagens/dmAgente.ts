/**
 * lib/mensagens/dmAgente.ts — a conversa 1:1 com um agente nas Mensagens (Canal.dmAgente). PURO.
 * Num chat estilo WhatsApp a pessoa fala com AQUELE contato: o agente da conversa responde sempre (também no primeiro
 * oi, não a Aura padrão), "tchau" não o tira da conversa e um @ de outro agente não traz ninguém. As regras de canal
 * compartilhado (lib/canal/alvo, lib/canal/dispensa) não valem aqui.
 */
export type SaidaDmAgente = { respondem: string[]; dispensadas: string[]; chamados: string[]; voltando: string[] };

export function respostaNoDmAgente(dmAgente: string, disponiveis: readonly string[]): SaidaDmAgente {
  return { respondem: disponiveis.includes(dmAgente) ? [dmAgente] : [], dispensadas: [], chamados: [], voltando: [] };
}

export const ehDmAgente = (c: { dmAgente?: string | null }): boolean => !!c.dmAgente;
