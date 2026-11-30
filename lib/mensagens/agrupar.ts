/** lib/mensagens/agrupar.ts — os separadores de dia da conversa ("Hoje", "Ontem", dd/mm/aaaa), no fuso de quem lê. PURO. */
const chave = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const dd = (n: number) => String(n).padStart(2, "0");

export function rotuloDoDia(d: Date, hoje: Date): string {
  if (chave(d) === chave(hoje)) return "Hoje";
  const ontem = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - 1);
  if (chave(d) === chave(ontem)) return "Ontem";
  return `${dd(d.getDate())}/${dd(d.getMonth() + 1)}/${d.getFullYear()}`;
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
