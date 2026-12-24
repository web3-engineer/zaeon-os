/**
 * lib/estudo/anel — a conta do ANEL da vista "Estudar" (o desenho Anéis do mapa, com o Play no centro). Puro.
 * O começo do estudo fica embaixo e, com as 4 fases do gerador, o objetivo (a fase Final) em cima: a pessoa vê para onde
 * está subindo. Com outro número de módulos, eles seguem em volta a partir de baixo.
 */
export type FatiaDoAnel = { ini: number; span: number };

const BAIXO = Math.PI / 2, VOLTA = Math.PI * 2;

/** onde cada módulo começa e quanto ocupa (radianos, no sentido do relógio), pelo número de lições */
export function fatiasDosModulos(licoes: readonly number[]): FatiaDoAnel[] {
  const n = licoes.map((x) => Math.max(1, x)), g = VOLTA / Math.max(1, n.reduce((s, x) => s + x, 0));
  if (n.length === 4) {
    const s1 = n[0]! * g, s4 = n[3]! * g, lado = (VOLTA - s1 - s4) / 2;
    return [{ ini: BAIXO - s1 / 2, span: s1 }, { ini: BAIXO + s1 / 2, span: lado }, { ini: BAIXO + VOLTA / 2 + s4 / 2, span: lado }, { ini: BAIXO + VOLTA / 2 - s4 / 2, span: s4 }];
  }
  let a = BAIXO - ((n[0] ?? 1) * g) / 2;
  return n.map((x) => { const f = { ini: a, span: x * g }; a += f.span; return f; });
}

/** o nome dentro da peça: até 2 linhas, quebrando no espaço ou no hífen ("Anti-" / "hipertensivos"), sem cortar com "…" */
export function linhasDoNome(nome: string, max = 13): string[] {
  const s = nome.trim();
  if (s.length <= max) return [s];
  const p = s.match(/[^\s-]+-?|-+/g) ?? [s];
  const juntar = (xs: string[]) => xs.reduce((r, x) => (r && !r.endsWith("-") ? `${r} ${x}` : r + x), "");
  let melhor = [s], maior = s.length;
  for (let i = 1; i < p.length; i++) {
    const l = [juntar(p.slice(0, i)), juntar(p.slice(i))], m = Math.max(l[0]!.length, l[1]!.length);
    if (m < maior) { melhor = l; maior = m; }
  }
  return melhor;
}

/** a letra que faz as linhas caberem em `comprimento` (e uma embaixo da outra em `altura`); encolhe, nunca passa de `base` */
export function letraQueCabe(linhas: readonly string[], comprimento: number, altura: number, base: number): number {
  const maior = Math.max(1, ...linhas.map((l) => l.length));
  return Math.max(2.5, Math.min(base, comprimento / (maior * 0.6), altura / (linhas.length * 1.15)));
}
