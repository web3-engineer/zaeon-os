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

const n2 = (x: number) => String(Math.round(x * 100) / 100);
/**
 * a PEÇA do anel novo: um setor de coroa com os cantos arredondados e um vão de largura CONSTANTE dos dois lados (o
 * ângulo recua mais no raio de dentro que no de fora, então os canais entre as peças ficam retos, não em cunha).
 * `a`→`b` em radianos, no sentido do relógio; `canto` e `vao` (metade do canal) em unidades do desenho.
 */
export function arcoRedondo(r1: number, r2: number, a: number, b: number, canto = 5, vao = 1.2, cx = 200, cy = 200): string {
  const a1 = a + vao / r1, b1 = b - vao / r1, a2 = a + vao / r2, b2 = b - vao / r2;
  if (b1 <= a1 || b2 <= a2) return "";
  // o canto não pode passar de metade da espessura nem de metade do lado de dentro (peça estreita)
  const c = Math.max(0, Math.min(canto, (r2 - r1) / 2, ((b1 - a1) * r1) / 2));
  const p = (r: number, an: number) => `${n2(cx + Math.cos(an) * r)} ${n2(cy + Math.sin(an) * r)}`;
  const d2 = c / r2, d1 = c / r1, g2 = b2 - a2 - 2 * d2 > Math.PI ? 1 : 0, g1 = b1 - a1 - 2 * d1 > Math.PI ? 1 : 0;
  return `M${p(r2 - c, a2)} Q${p(r2, a2)} ${p(r2, a2 + d2)} A${n2(r2)} ${n2(r2)} 0 ${g2} 1 ${p(r2, b2 - d2)} Q${p(r2, b2)} ${p(r2 - c, b2)} `
    + `L${p(r1 + c, b1)} Q${p(r1, b1)} ${p(r1, b1 - d1)} A${n2(r1)} ${n2(r1)} 0 ${g1} 0 ${p(r1, a1 + d1)} Q${p(r1, a1)} ${p(r1 + c, a1)}Z`;
}
/** um arco simples (linha) no raio `r`, de `a` a `b`; `horario` falso = desenhado ao contrário (o texto de baixo fica de pé) */
export function linhaDeArco(r: number, a: number, b: number, horario = true, cx = 200, cy = 200): string {
  const p = (an: number) => `${n2(cx + Math.cos(an) * r)} ${n2(cy + Math.sin(an) * r)}`, g = b - a > Math.PI ? 1 : 0;
  return horario ? `M${p(a)} A${n2(r)} ${n2(r)} 0 ${g} 1 ${p(b)}` : `M${p(b)} A${n2(r)} ${n2(r)} 0 ${g} 0 ${p(a)}`;
}
