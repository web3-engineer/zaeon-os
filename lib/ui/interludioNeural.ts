/**
 * O mergulho no cérebro (topo da landing). Quando o cérebro enche a tela, o ciclo das cenas PARA e este trecho roda
 * por cima: neurônios → rede neural → agentes feitos de caracteres se montam → quebram nós da rede → a energia pisca
 * pelos fios até o átomo. Depois o ciclo continua de onde parou (sinapses, DNA, cosmos…).
 * Aqui ficam o roteiro e a geometria, que dão para testar; quem pinta é components/sub/InterludioNeural.tsx.
 */

/** em que ponto do ciclo o mergulho começa (fração): o cérebro acabou de encher a tela (64% nos keyframes) */
export const GATILHO = 0.64;
/** até onde o mergulho ainda pode começar neste ciclo (antes de o cosmos entrar), caso os quadros travem */
export const JANELA_FIM = 0.72;
export const DURACAO_S = 10.5;

export type FaseNeural = "neuronios" | "rede" | "agentes" | "quebra" | "atomo";
export const FASES: readonly { fase: FaseNeural; inicio: number }[] = [
  { fase: "neuronios", inicio: 0 },
  { fase: "rede", inicio: 2.1 },
  { fase: "agentes", inicio: 3.9 },
  { fase: "quebra", inicio: 5.9 },
  { fase: "atomo", inicio: 7.7 },
];

export function faseNeural(t: number): { fase: FaseNeural; p: number } {
  const x = Math.min(DURACAO_S, Math.max(0, t));
  let i = FASES.length - 1;
  while (i > 0 && x < FASES[i].inicio) i--;
  const fim = i + 1 < FASES.length ? FASES[i + 1].inicio : DURACAO_S;
  return { fase: FASES[i].fase, p: (x - FASES[i].inicio) / (fim - FASES[i].inicio) };
}

export const suave = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/** sorteio que se repete (a cena é a mesma toda vez) */
export function sorteio(semente: number): () => number {
  let a = semente >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** o agente: um robozinho de antena, desenho nosso, montado com um caractere por "#" */
export const MASCARA_AGENTE: readonly string[] = [
  ".....#.....",
  ".....#.....",
  "..#######..",
  ".#########.",
  ".##.###.##.",
  ".#########.",
  ".#########.",
  "..##...##..",
  "..##...##..",
];
export function celulasDoAgente(): { x: number; y: number }[] {
  const saida: { x: number; y: number }[] = [];
  MASCARA_AGENTE.forEach((linha, y) => [...linha].forEach((c, x) => { if (c === "#") saida.push({ x, y }); }));
  return saida;
}

export type No = { x: number; y: number; camada: number };
/** a rede em camadas, em frações da tela (0..1), com todo nó ligado à camada seguinte */
export function redeEmCamadas(camadas: readonly number[] = [4, 6, 6, 6, 4]): { nos: No[]; fios: [number, number][] } {
  const nos: No[] = [], fios: [number, number][] = [], inicioDaCamada: number[] = [];
  camadas.forEach((quantos, c) => {
    inicioDaCamada.push(nos.length);
    for (let k = 0; k < quantos; k++) nos.push({ x: 0.16 + (0.68 * c) / (camadas.length - 1), y: 0.55 + ((k - (quantos - 1) / 2) * 0.6) / Math.max(...camadas), camada: c });
  });
  for (let c = 0; c + 1 < camadas.length; c++) for (let a = 0; a < camadas[c]; a++) for (let b = 0; b < camadas[c + 1]; b++) fios.push([inicioDaCamada[c] + a, inicioDaCamada[c + 1] + b]);
  return { nos, fios };
}

/** os nós que os agentes quebram: o de cima de cada camada do meio (os agentes ficam no alto, fora do texto) */
export function alvosDosAgentes(nos: readonly No[]): { no: number; quebra: number }[] {
  const ultima = Math.max(...nos.map((n) => n.camada));
  const inicio = FASES.find((f) => f.fase === "quebra")!.inicio;
  const saida: { no: number; quebra: number }[] = [];
  for (let c = 1; c < ultima; c++) {
    let melhor = -1;
    nos.forEach((n, i) => { if (n.camada === c && (melhor < 0 || n.y < nos[melhor].y)) melhor = i; });
    if (melhor >= 0) saida.push({ no: melhor, quebra: inicio + 0.25 + saida.length * 0.45 });
  }
  return saida;
}
