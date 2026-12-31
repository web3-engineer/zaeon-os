/**
 * A SAÚDE DA MEMÓRIA (PURO): o que a pessoa deveria olhar no próprio grafo. Memórias repetidas (o mesmo dito duas
 * vezes), memórias sem nenhuma obra por trás, memórias contestadas pelo Conselho e memórias apoiadas numa obra que
 * foi retratada. Nada aqui muda a memória: só aponta, e a pessoa decide (esquecer, corrigir, desligar da obra).
 */
import type { GrafoDaMemoria, Neuronio } from "./grafo";

const PARADAS = new Set("a o e é de da do das dos um uma que em no na nos nas para por com se os as ao à mais como the of and to in is a for".split(" "));
export const palavrasDe = (t: string): Set<string> =>
  new Set(t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[^a-z0-9]+/).filter((p) => p.length > 2 && !PARADAS.has(p)));
/** quanto dois textos dizem o mesmo (0..1): palavras em comum sobre o total de palavras dos dois */
export function parecenca(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let comum = 0;
  for (const p of a) if (b.has(p)) comum += 1;
  return comum / (a.size + b.size - comum);
}

export const LIMIAR_REPETIDA = 0.8;
/** acima disto a comparação par a par fica cara demais para a tela: olha só as mais recentes */
export const MAX_COMPARADAS = 600;

export type SaudeDaMemoria = {
  total: number;
  /** grupos de memórias que dizem o mesmo (a primeira de cada grupo é a que fica) */
  repetidas: string[][];
  semFonte: string[];
  contestadas: string[];
  /** memórias apoiadas numa obra retratada, com a obra */
  retratadas: { memoria: string; obra: string }[];
  /** 0..100: a parte da memória que não pede atenção */
  nota: number;
};

export function saudeDaMemoria(g: GrafoDaMemoria, limiar = LIMIAR_REPETIDA): SaudeDaMemoria {
  const vivos = g.neuronios.filter((n) => !n.aposentado);
  const retratadas = new Set(g.livros.filter((l) => l.estado === "retratada").map((l) => l.id));
  const olhar = vivos.slice(0, MAX_COMPARADAS).map((n) => ({ n, p: palavrasDe(n.texto) }));
  const grupoDe = new Map<string, string[]>(), visto = new Set<string>();
  for (let i = 0; i < olhar.length; i++) {
    if (visto.has(olhar[i].n.id) || olhar[i].p.size < 3) continue;
    for (let j = i + 1; j < olhar.length; j++) {
      if (visto.has(olhar[j].n.id) || parecenca(olhar[i].p, olhar[j].p) < limiar) continue;
      const grupo = grupoDe.get(olhar[i].n.id) ?? [olhar[i].n.id];
      grupo.push(olhar[j].n.id); grupoDe.set(olhar[i].n.id, grupo); visto.add(olhar[j].n.id);
    }
  }
  const repetidas = [...grupoDe.values()];
  const semFonte = vivos.filter((n) => n.sustento === "solta").map((n) => n.id);
  const contestadas = vivos.filter((n) => n.sustento === "contestada").map((n) => n.id);
  const comRetratada = vivos.flatMap((n: Neuronio) => n.obras.filter((o) => retratadas.has(o)).map((obra) => ({ memoria: n.id, obra })));
  // o que pede atenção de verdade: repetição, contestação e fonte retratada (memória sem fonte é normal em conversa)
  const atencao = new Set([...repetidas.flatMap((r) => r.slice(1)), ...contestadas, ...comRetratada.map((r) => r.memoria)]);
  return { total: vivos.length, repetidas, semFonte, contestadas, retratadas: comRetratada, nota: vivos.length ? Math.round(100 * (1 - atencao.size / vivos.length)) : 100 };
}
