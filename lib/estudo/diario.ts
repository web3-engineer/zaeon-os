/** DIÁRIO DO ESTUDO (PURO): o resultado das lições não guarda data, então o diário nasce de retratos. Cada vez que a pessoa abre
 *  o Resumo, o retrato do dia é atualizado (lições feitas, perguntas respondidas, tempo). O que ela fez num dia é a diferença para
 *  o retrato anterior. Fica neste aparelho, por estudo. */
import { chaveDoEstudo, type Guarda } from "./favoritas";
import type { ResumoDoEstudo } from "./resultado";

export type Retrato = { dia: string; feitas: number; respondidas: number; seg: number };
export type DiaDoDiario = { dia: string; licoes: number; perguntas: number; seg: number };
export const MAX_DIAS = 400;
export const chaveDoDiario = (titulo: string) => chaveDoEstudo(titulo).replace("favoritas", "diario");
/** o dia no relógio da pessoa, AAAA-MM-DD */
export const diaDe = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);

export function lerRetratos(g: Guarda, titulo: string): Retrato[] {
  try {
    const v: unknown = JSON.parse(g.getItem(chaveDoDiario(titulo)) ?? "[]");
    if (!Array.isArray(v)) return [];
    return v.filter((x): x is Retrato => !!x && typeof x === "object" && /^\d{4}-\d{2}-\d{2}$/.test(String((x as Retrato).dia)))
      .map((x) => ({ dia: x.dia, feitas: n(x.feitas), respondidas: n(x.respondidas), seg: n(x.seg) })).sort((a, b) => a.dia.localeCompare(b.dia)).slice(-MAX_DIAS);
  } catch { return []; }
}
/** atualiza o retrato de hoje; não grava se nada mudou nem se o estudo ainda está zerado e sem história */
export function anotarNoDiario(g: Guarda, titulo: string, r: Pick<ResumoDoEstudo, "feitas" | "respondidas" | "seg">, hoje: Date): Retrato[] {
  const atual = lerRetratos(g, titulo), dia = diaDe(hoje), novo: Retrato = { dia, feitas: n(r.feitas), respondidas: n(r.respondidas), seg: n(r.seg) };
  const ultimo = atual[atual.length - 1];
  if (!ultimo && !novo.feitas && !novo.respondidas && novo.seg < 30) return atual;
  if (ultimo && ultimo.feitas === novo.feitas && ultimo.respondidas === novo.respondidas && ultimo.seg === novo.seg) return atual;
  if (ultimo && ultimo.dia > dia) return atual; // relógio voltou: não reescreve a história
  const lista = [...atual.filter((x) => x.dia !== dia), novo].slice(-MAX_DIAS);
  try { g.setItem(chaveDoDiario(titulo), JSON.stringify(lista)); } catch { /* sem espaço: o diário só não cresce */ }
  return lista;
}
/** o que foi feito em cada dia, do mais novo para o mais antigo; o primeiro retrato conta inteiro; dia sem avanço não entra */
export function diasDoDiario(retratos: readonly Retrato[]): DiaDoDiario[] {
  const out: DiaDoDiario[] = [];
  retratos.forEach((r, i) => {
    const a = retratos[i - 1] ?? { feitas: 0, respondidas: 0, seg: 0 };
    const d = { dia: r.dia, licoes: Math.max(0, r.feitas - a.feitas), perguntas: Math.max(0, r.respondidas - a.respondidas), seg: Math.max(0, r.seg - a.seg) };
    if (d.licoes || d.perguntas || d.seg >= 60) out.push(d);
  });
  return out.reverse();
}
/** dias seguidos de estudo terminando hoje ou ontem (0 se a sequência já quebrou) */
export function sequencia(dias: readonly DiaDoDiario[], hoje: Date): number {
  const tem = new Set(dias.map((d) => d.dia)), c = new Date(hoje); c.setHours(12, 0, 0, 0);
  if (!tem.has(diaDe(c))) c.setDate(c.getDate() - 1);
  let k = 0; while (tem.has(diaDe(c))) { k++; c.setDate(c.getDate() - 1); }
  return k;
}

/** PANORAMA DE TODOS OS ESTUDOS: junta os diários dos estudos da pessoa neste aparelho. Diz quantos dias ela estudou, a sequência
 *  contando qualquer estudo, e qual estudo está parado há mais tempo (o que retomar). Estudo sem diário não entra. */
export type Panorama = { dias: DiaDoDiario[]; seguidos: number; porEstudo: { titulo: string; ultimoDia: string; diasParado: number; dias: number }[]; retomar: { titulo: string; diasParado: number } | null };
export const DIAS_PARA_RETOMAR = 3;
const meioDia = (dia: string) => new Date(`${dia}T12:00:00`).getTime();
export function panoramaDosEstudos(g: Guarda, titulos: readonly string[], hoje: Date): Panorama {
  const soma = new Map<string, DiaDoDiario>(), porEstudo: Panorama["porEstudo"] = [], vistos = new Set<string>(), agora = meioDia(diaDe(hoje));
  for (const titulo of titulos) {
    const chave = chaveDoDiario(titulo); if (vistos.has(chave)) continue; vistos.add(chave);
    const dias = diasDoDiario(lerRetratos(g, titulo)); if (!dias.length) continue;
    for (const d of dias) { const a = soma.get(d.dia) ?? { dia: d.dia, licoes: 0, perguntas: 0, seg: 0 }; soma.set(d.dia, { dia: d.dia, licoes: a.licoes + d.licoes, perguntas: a.perguntas + d.perguntas, seg: a.seg + d.seg }); }
    const ultimoDia = dias[0]!.dia;
    porEstudo.push({ titulo, ultimoDia, diasParado: Math.max(0, Math.round((agora - meioDia(ultimoDia)) / 86_400_000)), dias: dias.length });
  }
  const dias = [...soma.values()].sort((a, b) => b.dia.localeCompare(a.dia));
  porEstudo.sort((a, b) => b.diasParado - a.diasParado || a.titulo.localeCompare(b.titulo));
  const parado = porEstudo.length >= 2 && porEstudo[0]!.diasParado >= DIAS_PARA_RETOMAR ? porEstudo[0]! : null;
  return { dias, seguidos: sequencia(dias, hoje), porEstudo, retomar: parado ? { titulo: parado.titulo, diasParado: parado.diasParado } : null };
}
