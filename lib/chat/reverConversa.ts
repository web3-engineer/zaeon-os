/**
 * REVER A CONVERSA TURNO A TURNO (PURO): junta cada pedido da pessoa com a resposta que veio depois e com os passos que
 * o agente deu naquele turno, para a pessoa percorrer a conversa de trás para a frente e de volta sem rolar tudo.
 * É uma releitura do que ficou guardado na conversa: os eventos internos do agente (chamadas de ferramenta, tempos)
 * não estão aqui, só os rótulos dos passos que apareceram na tela.
 */
export type MsgParaRever = { id: string; role: "user" | "assistant"; text?: string; passos?: readonly { rotulo: string }[] };
export type Turno = { n: number; pedido: string; resposta: string; passos: string[]; idDoPedido: string | null; idDaResposta: string | null };

export const MAX_PEDIDO = 240, MAX_RESPOSTA = 420, MIN_TURNOS_PARA_REVER = 2;

const umaLinha = (t: unknown, max: number): string => {
  const s = String(t ?? "").replace(/\s+/g, " ").trim();
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
};

/** um turno por pedido; respostas seguidas do mesmo pedido se juntam; resposta sem pedido antes (saudação) vira turno sem pedido */
export function turnosDaConversa(conversa: readonly MsgParaRever[]): Turno[] {
  const turnos: Turno[] = [];
  let aberto: { pedido: string; idDoPedido: string | null; respostas: string[]; passos: string[]; idDaResposta: string | null } | null = null;
  const fechar = () => {
    if (!aberto) return;
    if (aberto.pedido || aberto.respostas.length) turnos.push({ n: turnos.length + 1, pedido: umaLinha(aberto.pedido, MAX_PEDIDO), resposta: umaLinha(aberto.respostas.join(" "), MAX_RESPOSTA), passos: aberto.passos, idDoPedido: aberto.idDoPedido, idDaResposta: aberto.idDaResposta });
    aberto = null;
  };
  for (const m of conversa) {
    const texto = String(m.text ?? "").trim();
    if (m.role === "user") {
      if (!texto) continue;
      fechar(); aberto = { pedido: texto, idDoPedido: m.id, respostas: [], passos: [], idDaResposta: null };
    } else {
      if (!aberto) aberto = { pedido: "", idDoPedido: null, respostas: [], passos: [], idDaResposta: null };
      if (texto) { aberto.respostas.push(texto); aberto.idDaResposta = m.id; }
      for (const p of m.passos ?? []) { const r = umaLinha(p.rotulo, 120); if (r && aberto.passos[aberto.passos.length - 1] !== r) aberto.passos.push(r); }
    }
  }
  fechar();
  return turnos;
}

/** a posição pedida, presa ao que existe (começa no último turno quando a posição é inválida) */
export function posicaoValida(posicao: number, total: number): number {
  if (total <= 0) return 0;
  return Number.isInteger(posicao) && posicao >= 0 && posicao < total ? posicao : total - 1;
}

export const valeRever = (turnos: readonly Turno[]): boolean => turnos.length >= MIN_TURNOS_PARA_REVER;
