/**
 * components/estudo/mapa/cores — as cores do mapa: o ESTADO de cada nó (preenchimento) e a pessoa que fez (borda).
 */
import type { EstadoNo } from "@/lib/estudo/mapa/tipos";
import { C } from "../estilo";

export const COR_ESTADO: Record<EstadoNo, string> = { feito: C.verde, agora: C.ambar, falta: "rgba(232,246,255,.28)", falhou: C.coral };

export const corDoEstado = (e: EstadoNo): string => COR_ESTADO[e] ?? COR_ESTADO.falta;

export const NOME_ESTADO: Record<EstadoNo, string> = { feito: "Feito com prova", agora: "Fazendo agora", falta: "Falta", falhou: "Falhou na prova" };

/** a paleta das pessoas (quando o mapa não diz a cor de cada uma): o mesmo id sempre na mesma cor */
const PALETA = ["#c07ad8", "#5fbf8f", "#3a9ee5", "#e59a3a", "#e55f8a", "#8fd0c4"];
export function corPorId(id?: string): string {
  if (!id) return "rgba(127,224,255,.45)";
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return PALETA[h % PALETA.length];
}
