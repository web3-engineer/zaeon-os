/**
 * O véu de caracteres do topo da landing. As cenas de fundo (peixes, árvore, corpo, coração, cérebro, cosmos,
 * átomos) continuam as mesmas, num ciclo em CSS (lib/ui/cicloFundo). O véu é uma camada por cima: na entrada de cada cena ele
 * cobre o fundo e deixa a cena aparecer SÓ por dentro dos caracteres; depois se abre e fica a imagem inteira.
 * Aqui está a conta que dá para testar; quem pinta é components/sub/MatrixVeu.tsx.
 */

export const GLIFOS = "ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ0123456789Zλπ∑∂<>/=+";

export { CICLO_S } from "./cicloFundo";
import { CICLO_S } from "./cicloFundo";

/**
 * Quando cada cena COMEÇA a aparecer, em fração do ciclo — os mesmos números dos keyframes da folha de estilo
 * (a ÚLTIMA definição de cada um, que é a que vale; o teste confere um por um): natureza, corpo, coração, cérebro, cosmos, átomos e a volta do mar. O DNA não tem passagem própria: ele
 * entra logo depois do mergulho no cérebro e o cosmos vem 2,7 s depois — duas capas seguidas cobririam a cena toda.
 */
export const ENTRADAS: readonly { cena: string; quadros: string; em: number }[] = [
  { cena: "natureza", quadros: "mostrar-natureza", em: 0.177108 },
  { cena: "corpo", quadros: "revelar-anatomia", em: 0.379519 },
  { cena: "coracao", quadros: "revelar-coracao", em: 0.495 },
  { cena: "cerebro", quadros: "aproximar-cerebro", em: 0.5724 },
  { cena: "cosmos", quadros: "revelar-cosmos", em: 0.725 },
  { cena: "atomos", quadros: "revelar-atomos", em: 0.831324 },
  { cena: "mar", quadros: "revelar-mar", em: 0.96 },
];

const FECHA = 0.5, SO_LETRAS = 1.3, ABRE = 1.2;
const suave = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/**
 * Quanto o véu cobre o fundo no instante `t` (s): 1 = a cena só aparece por dentro dos caracteres; 0 = a cena
 * original inteira, sem véu. Fecha um pouco antes de cada entrada, fica fechado enquanto a cena nasce e abre.
 */
export function cobertura(t: number): number {
  const agora = ((t % CICLO_S) + CICLO_S) % CICLO_S;
  let maior = 0;
  for (const e of ENTRADAS) {
    const d = agora - e.em * CICLO_S;
    const v = d < -FECHA ? 0 : d < 0 ? suave((d + FECHA) / FECHA) : d <= SO_LETRAS ? 1 : 1 - suave((d - SO_LETRAS) / ABRE);
    if (v > maior) maior = v;
  }
  return maior;
}

/**
 * A abertura da página: o mar já está na tela no instante 0, então a primeira coisa que se vê é ele em caracteres.
 * `desde` = segundos desde que o véu começou a pintar.
 */
export function abertura(desde: number): number {
  return desde <= SO_LETRAS ? 1 : 1 - suave((desde - SO_LETRAS) / ABRE);
}

/** a grade para um tamanho de tela: célula maior em tela grande e no modo leve, para o custo não explodir */
export function grade(largura: number, altura: number, leve = false): { celW: number; celH: number; cols: number; rows: number } {
  const base = largura >= 2200 ? 17 : largura >= 1200 ? 14 : 11;
  const celH = leve ? base + 5 : base;
  const celW = Math.round(celH * 0.74);
  return { celW, celH, cols: Math.max(1, Math.ceil(largura / celW)), rows: Math.max(1, Math.ceil(altura / celH)) };
}
