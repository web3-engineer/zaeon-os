/**
 * lib/coletivo/progresso.ts — o estado de cada tema PARA UMA PESSOA na sala (puro).
 *
 * O domínio vem do SkillProgress de sempre (o juiz do chat sobe). A sala acrescenta a TRAVA: um tema só libera quando
 * todos os pré-requisitos tiveram o TESTE individual aprovado nesta sala — domínio sozinho não destrava nada.
 *   escondido        — pré-requisito sem teste aprovado (fora da tela: "+N temas à frente")
 *   liberado         — dá pra estudar
 *   pronto_pro_teste — liberado e domínio ≥ 0,8: o botão do teste aparece
 *   aprovado         — passou no teste individual
 *   validado         — também passou num teste coletivo do tema
 */
import { MASTERY_THRESHOLD, type SkillNodeState } from "@/lib/skilltree/types";

export type StatusTema = "escondido" | "liberado" | "pronto_pro_teste" | "aprovado" | "validado";

export type TemaNaSala = {
  id: string;
  title: string;
  summary: string;
  level: number;
  prereqs: string[];
  mastery: number;
  status: StatusTema;
  /** foi mal no teste coletivo: a IA sugere revisar no chat individual */
  revisar?: true;
};

export function temasNaSala(
  states: SkillNodeState[], aprovados: Set<string>, validados: Set<string>, revisar: Set<string> = new Set(),
): TemaNaSala[] {
  return states.map((s) => {
    let status: StatusTema;
    if (aprovados.has(s.id)) status = validados.has(s.id) ? "validado" : "aprovado";
    else if (!s.prereqs.every((p) => aprovados.has(p))) status = "escondido";
    else status = s.mastery >= MASTERY_THRESHOLD ? "pronto_pro_teste" : "liberado";
    return {
      id: s.id, title: s.title, summary: s.summary, level: s.level, prereqs: s.prereqs, mastery: s.mastery, status,
      ...(revisar.has(s.id) ? { revisar: true as const } : {}),
    };
  });
}

/** o que aparece primeiro: só os temas abertos; o resto vira um número */
export function visiveis(temas: TemaNaSala[]): { temas: TemaNaSala[]; aFrente: number } {
  const abertos = temas.filter((t) => t.status !== "escondido");
  return { temas: abertos, aFrente: temas.length - abertos.length };
}

export const podeComecarTeste = (t: TemaNaSala): boolean => t.status === "pronto_pro_teste";
