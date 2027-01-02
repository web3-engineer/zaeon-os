/** Geometria do anel de estudo da landing (centro em 0,0). Mesma regra do anel da Sala: a fase 1 embaixo, a 4 em cima. */
export type Fase = { id: "fundamento" | "prova" | "produto" | "final"; cor: string; licoes: readonly string[]; ini: number; span: number; partes: readonly number[] };

export const RAIOS = { centro: 74, fase0: 80, fase1: 124, licao0: 128, licao1: 222, parte0: 226, parte1: 262 } as const;

/** 12 lições de 30° — os nomes são as etapas em que a Zaeon quebra QUALQUER assunto, não um exemplo; `partes` = lições que têm pedaço no anel de fora (ele é incompleto de propósito) */
export const FASES: readonly Fase[] = [
  { id: "fundamento", cor: "#7fe0ff", ini: 30, span: 120, licoes: ["conceitos", "fontes", "termos", "exemplos"], partes: [] },
  { id: "prova", cor: "#9d92ff", ini: 150, span: 90, licoes: ["exercicio", "simulacao", "teste"], partes: [1, 2] },
  { id: "produto", cor: "#f07fcd", ini: 300, span: 90, licoes: ["projeto", "montagem", "revisao"], partes: [0, 1] },
  { id: "final", cor: "#ffc468", ini: 240, span: 60, licoes: ["entrega", "credencial"], partes: [1] },
];

const rad = (g: number) => (g * Math.PI) / 180;
const n = (x: number) => Math.round(x * 100) / 100;
export const ponto = (r: number, graus: number): [number, number] => [n(Math.cos(rad(graus)) * r), n(Math.sin(rad(graus)) * r)];

/** um pedaço de anel entre dois raios e dois ângulos (graus, sentido horário, 90 = embaixo) */
export function arco(r1: number, r2: number, a: number, b: number): string {
  const g = b - a > 180 ? 1 : 0;
  const [x1, y1] = ponto(r1, a), [x2, y2] = ponto(r2, a), [x3, y3] = ponto(r2, b), [x4, y4] = ponto(r1, b);
  return `M${x1} ${y1}L${x2} ${y2}A${r2} ${r2} 0 ${g} 1 ${x3} ${y3}L${x4} ${y4}A${r1} ${r1} 0 ${g} 0 ${x1} ${y1}Z`;
}

/** a linha curva em que o nome da fase se apoia, sempre de pé: na metade de baixo ela corre ao contrário */
export function linhaDoNome(r: number, a: number, b: number): string {
  const meio = (((a + b) / 2) % 360 + 360) % 360, embaixo = meio > 0 && meio < 180;
  const [de, ate] = embaixo ? [b, a] : [a, b];
  const [x1, y1] = ponto(r, de), [x2, y2] = ponto(r, ate);
  return `M${x1} ${y1}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} ${embaixo ? 0 : 1} ${x2} ${y2}`;
}

/** giro do nome da lição: no sentido do raio, sem nunca ficar de cabeça para baixo */
export function giroDoNome(graus: number): number {
  const a = ((graus % 360) + 360) % 360;
  return a > 90 && a < 270 ? a - 180 : a;
}
