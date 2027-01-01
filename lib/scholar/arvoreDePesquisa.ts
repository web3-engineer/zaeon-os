/**
 * ÁRVORE DE PESQUISA (PURO): a pessoa escreve a pergunta principal e as subperguntas em tópicos recuados; com um limite
 * de profundidade e de largura (subperguntas por pergunta), sai o que fica, o que é cortado e por quê, e a ordem de
 * trabalho: um nível por vez, com as perguntas do mesmo nível em paralelo, em lotes do tamanho pedido.
 * É o planejamento da árvore: não cria as subperguntas nem faz as buscas, como a referência; isso continua com a pessoa
 * ou com a pesquisa do chat.
 */
export const MAX_ENTRADA = 100_000, MAX_NOS = 500, PROF_MAX = 8, LARG_MAX = 20, PARALELO_MAX = 20;
export type No = { id: string; texto: string; nivel: number; pai: string | null; linha: number };
export type Corte = { no: No; motivo: "profundidade" | "largura" | "ramo" };
export type Plano = { nos: No[]; mantidos: No[]; cortados: Corte[]; niveis: No[][]; lotes: No[][]; profundidade: number; largura: number; paralelo: number; avisos: string[] };

export function lerArvore(texto: string): { nos: No[]; avisos: string[] } {
  const nos: No[] = [], avisos: string[] = [], pilha: { recuo: number; no: No; filhos: number }[] = []; let raizes = 0;
  for (const [i, l] of String(texto ?? "").slice(0, MAX_ENTRADA).split(/\r?\n/).entries()) {
    if (!l.trim() || l.trim().startsWith("#")) continue; if (nos.length >= MAX_NOS) { avisos.push(`A árvore tem mais de ${MAX_NOS} perguntas; li só as primeiras.`); break; }
    const m = /^([ \t]*)(?:[-*+•]\s+|\d+[.)]\s+)?(.*)$/.exec(l)!, recuo = m[1].replace(/\t/g, "    ").length, t = m[2].replace(/[\u0000-\u001f]+/g, " ").trim().slice(0, 300); if (!t) continue;
    while (pilha.length && pilha[pilha.length - 1].recuo >= recuo) pilha.pop();
    const cima = pilha[pilha.length - 1], id = cima ? `${cima.no.id}.${++cima.filhos}` : String(++raizes), no: No = { id, texto: t, nivel: pilha.length, pai: cima?.no.id ?? null, linha: i + 1 };
    nos.push(no); pilha.push({ recuo, no, filhos: 0 });
  }
  if (raizes > 1) avisos.push(`Há ${raizes} perguntas sem recuo; tratei cada uma como uma pesquisa separada.`);
  return { nos, avisos };
}
const inteiro = (v: number | undefined, padrao: number, max: number) => Math.min(max, Math.max(1, Math.floor(Number.isFinite(v as number) ? (v as number) : padrao)));
export function planoDaArvore(texto: string, o: { profundidade?: number; largura?: number; paralelo?: number } = {}): Plano | null {
  const { nos, avisos } = lerArvore(texto); if (!nos.length) return null;
  const profundidade = inteiro(o.profundidade, 2, PROF_MAX), largura = inteiro(o.largura, 3, LARG_MAX), paralelo = inteiro(o.paralelo, 3, PARALELO_MAX), fora = new Set<string>(), mantidos: No[] = [], cortados: Corte[] = [];
  for (const n of nos) {
    const ordem = Number(n.id.split(".").pop()), motivo: Corte["motivo"] | null = n.pai && fora.has(n.pai) ? "ramo" : n.nivel > profundidade ? "profundidade" : n.pai && ordem > largura ? "largura" : null;
    if (motivo) { fora.add(n.id); cortados.push({ no: n, motivo }); } else mantidos.push(n);
  }
  const niveis: No[][] = []; for (const n of mantidos) (niveis[n.nivel] ??= []).push(n);
  const lotes: No[][] = []; for (const nv of niveis) for (let i = 0; i < (nv?.length ?? 0); i += paralelo) lotes.push(nv.slice(i, i + paralelo));
  if (mantidos.every((n) => n.nivel === 0) && nos.length === mantidos.length) avisos.push("Só há a pergunta principal. Recue as subperguntas embaixo dela para formar a árvore.");
  return { nos, mantidos, cortados, niveis: niveis.map((n) => n ?? []), lotes, profundidade, largura, paralelo, avisos };
}
export const MOTIVO: Record<Corte["motivo"], string> = { profundidade: "passa da profundidade", largura: "passa da largura", ramo: "o ramo acima foi cortado" };
export function planoEmTexto(p: Plano): string {
  const l = [`Árvore de pesquisa: ${p.mantidos.length} de ${p.nos.length} perguntas, profundidade ${p.profundidade}, largura ${p.largura}, ${p.paralelo} por vez.`, ""];
  p.lotes.forEach((lote, i) => { l.push(`Rodada ${i + 1} (nível ${lote[0].nivel}):`); for (const n of lote) l.push(`  ${n.id} ${n.texto}`); });
  if (p.cortados.length) l.push("", "Ficaram de fora:", ...p.cortados.map((c) => `  ${c.no.id} ${c.no.texto} (${MOTIVO[c.motivo]})`));
  return l.join("\n") + "\n";
}
