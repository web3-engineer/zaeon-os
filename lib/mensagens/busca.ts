/**
 * lib/mensagens/busca.ts — a busca das Mensagens (sem acento, sem maiúscula). PURO e isomórfico: a tela e o servidor
 * (#998: a busca na conversa toda) usam a mesma regra — o que um acha, o outro também acha.
 */
export const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export const casaBusca = (titulo: string, busca: string) => !busca.trim() || semAcento(titulo).includes(semAcento(busca.trim()));
