/**
 * lib/mensagens/agrupar.ts — os separadores de dia da conversa ("Hoje", "Ontem", "27 de novembro"), no fuso de quem lê.
 * PURO. #968 PR 2: o dia por extenso (antes "27/11/2026"); o ano só quando não é o deste ano.
 */
const chave = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

export function rotuloDoDia(d: Date, hoje: Date): string {
  if (chave(d) === chave(hoje)) return "Hoje";
  const ontem = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - 1);
  if (chave(d) === chave(ontem)) return "Ontem";
  const dia = `${d.getDate()} de ${MESES[d.getMonth()]}`;
  return d.getFullYear() === hoje.getFullYear() ? dia : `${dia} de ${d.getFullYear()}`;
}

export function agruparPorDia<M extends { createdAt: string }>(msgs: readonly M[], hoje: Date): { dia: string; msgs: M[] }[] {
  const out: { dia: string; msgs: M[] }[] = [];
  for (const m of msgs) {
    const dia = rotuloDoDia(new Date(m.createdAt), hoje);
    const ult = out[out.length - 1];
    if (ult && ult.dia === dia) ult.msgs.push(m);
    else out.push({ dia, msgs: [m] });
  }
  return out;
}
