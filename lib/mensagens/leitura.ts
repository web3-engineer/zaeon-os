/**
 * lib/mensagens/leitura.ts — o que conta como NÃO LIDA e os tiques ✓/✓✓ das Mensagens. PURO.
 * Não lida = mensagem depois do cursor (`CanalLeitura.lidoAte`) que não é minha nem linha de sistema. A mesma regra
 * vale no Prisma (`filtroNaoLidas`, a contagem da lista) e na tela (`contaNaoLida`), lado a lado pra não divergirem.
 */
export type MsgParaLeitura = { autorTipo: string; autorId: string; createdAt: Date };

export function contaNaoLida(m: MsgParaLeitura, eu: string, lidoAte: Date | null): boolean {
  if (m.autorTipo === "sistema" || m.autorId === eu) return false;
  return !lidoAte || m.createdAt.getTime() > lidoAte.getTime();
}

/** O `where` do `canalMensagem.count` das não lidas de um canal. */
export function filtroNaoLidas(canalId: string, eu: string, lidoAte: Date | null) {
  return {
    canalId,
    autorId: { not: eu },
    autorTipo: { not: "sistema" },
    ...(lidoAte ? { createdAt: { gt: lidoAte } } : {}),
  };
}

export type TipoConversa = "pessoa" | "agente" | "grupo";
export type Tique = "enviada" | "lida";

/**
 * ✓ enviada (gravou) · ✓✓ lida. Só nas MINHAS mensagens e só em conversa 1:1: com pessoa, quando o cursor dela passou
 * da mensagem; com agente, quando ele respondeu depois dela. Em grupo não há recibo (ninguém sabe quem leu).
 */
export function tique(
  m: { autorId: string; createdAt: string },
  eu: string,
  outro: { tipo: TipoConversa; lidoAte: string | null; agenteRespondeuEm: string | null },
): Tique | null {
  if (m.autorId !== eu || outro.tipo === "grupo") return null;
  const marco = outro.tipo === "pessoa" ? outro.lidoAte : outro.agenteRespondeuEm;
  return marco && Date.parse(marco) >= Date.parse(m.createdAt) ? "lida" : "enviada";
}
