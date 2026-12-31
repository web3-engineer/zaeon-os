/**
 * RASCUNHO DE HABILIDADE A PARTIR DE UM REGISTRO (PURO): a pessoa cola o que fez numa tarefa que deu certo (o
 * histórico do terminal, com ou sem o sinal de comando, e notas soltas) e sai o começo de uma habilidade: os
 * comandos viram passos, as linhas "nota:", "cuidado:" ou "atenção:" viram cuidados. Antes, o registro passa pela
 * limpeza de chaves e dados pessoais; comandos de olhar em volta (cd, ls, git status) e repetições saem; caminhos
 * absolutos e identificadores de commit viram marcadores, para a habilidade servir em outro lugar.
 * É um rascunho por regra, sem modelo: não entende o porquê de cada passo e não escreve nome nem descrição.
 */
import { limparRegistro } from "./limparRegistro";

export const MAX_PASSOS = 30;
export type RascunhoDeSkill = { passos: string; cuidados: string; quantos: number; descartadas: number; limpos: number; cortado: boolean };

const RUIDO = /^(cd|ls|ll|la|pwd|clear|exit|history|whoami|date|which|man|cat|less|more|head|tail|echo|open|code|vim?|nano)(\s|$)|^git\s+(status|diff|log|show|branch)(\s|$)/i;
const NOTA = /^(?:#+\s*)?(nota|cuidado|aten[cç][aã]o|obs|importante)\s*[:\-]\s*(.+)$/i;
const generalizar = (c: string) => c.replace(/(?<![\w.\]])~?\/(?:(?:[\w.@-]+|\[[^\]\n]{1,30}\])\/)*(?:[\w.@-]+|\[[^\]\n]{1,30}\])/g, (m) => (m.includes("/", 1) || m.startsWith("~") ? (/\.\w{1,6}$/.test(m) ? "<arquivo>" : "<pasta>") : m)).replace(/\b[0-9a-f]{7,40}\b/g, (m) => (/[a-f]/.test(m) && /\d/.test(m) ? "<commit>" : m)).replace(/\s+/g, " ").trim();
export function rascunhoDeSkill(registro: string): RascunhoDeSkill {
  const limpo = limparRegistro(String(registro ?? "")), passos: string[] = [], cuidados: string[] = [], vistos = new Set<string>(); let descartadas = 0, cortado = false;
  for (const bruta of limpo.texto.split(/\r?\n/)) {
    let l = bruta.trim(); if (!l) continue; const nota = l.match(NOTA); if (nota) { const t = nota[2].trim().slice(0, 300); if (!cuidados.includes(t)) cuidados.push(t); continue; }
    if (l.startsWith("#")) { descartadas++; continue; }
    l = l.replace(/^\d+\s{1,3}(?=\S)/, "").replace(/^[^$%❯➜\n]{0,60}?[$%❯➜]\s+/, "").trim(); if (!l || RUIDO.test(l)) { descartadas++; continue; }
    const g = generalizar(l).slice(0, 300); if (vistos.has(g)) { descartadas++; continue; } vistos.add(g);
    if (passos.length >= MAX_PASSOS) { cortado = true; continue; } passos.push(`Rodar \`${g.replace(/`/g, "'")}\``);
  }
  return { passos: passos.join("\n"), cuidados: cuidados.join("\n"), quantos: passos.length, descartadas, limpos: limpo.total, cortado };
}
