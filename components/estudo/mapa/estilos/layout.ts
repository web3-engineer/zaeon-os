/**
 * components/estudo/mapa/estilos/layout — geometria PURA que mais de um estilo usa: a árvore "arrumada" (folhas em
 * fila, pai no meio dos filhos, profundidade em colunas), a árvore radial e a lista de nós em ordem.
 */
import { folhas, profundidade } from "@/lib/estudo/mapa/mapa";
import type { NoArvore } from "@/lib/estudo/mapa/tipos";

export type Ponto = { x: number; y: number; nivel: number };

/** todos os nós, pai antes dos filhos */
export const emOrdem = (r: NoArvore): NoArvore[] => [r, ...r.filhos.flatMap(emOrdem)];

/**
 * árvore arrumada: cada folha numa linha (de `y0` a `y1`), o pai na média dos filhos, o nível na coluna
 * x = x0 + nivel × passoX. Profundidade 0 (só a raiz) → a raiz no meio.
 */
export function arvoreArrumada(r: NoArvore, o: { x0: number; passoX: number; y0: number; y1: number }): Map<string, Ponto> {
  const fs = folhas(r);
  const passoY = (o.y1 - o.y0) / Math.max(fs.length, 1);
  const pos = new Map<string, Ponto>();
  let i = 0;
  const ir = (n: NoArvore, nivel: number): number => {
    let y: number;
    if (!n.filhos.length) { y = o.y0 + passoY * (i + 0.5); i++; }
    else { const ys = n.filhos.map((c) => ir(c, nivel + 1)); y = (ys[0] + ys[ys.length - 1]) / 2; }
    pos.set(n.id, { x: o.x0 + nivel * o.passoX, y, nivel });
    return y;
  };
  ir(r, 0);
  return pos;
}

/** árvore radial: as folhas dividem a volta (pelo peso), o pai no ângulo médio dos filhos, o raio cresce com o nível */
export function arvoreRadial(r: NoArvore, o: { cx: number; cy: number; raio: number }): Map<string, Ponto & { ang: number }> {
  const D = Math.max(profundidade(r), 1);
  const pos = new Map<string, Ponto & { ang: number }>();
  let acum = 0;
  const total = Math.max(r.pesoTotal, 1);
  const ir = (n: NoArvore, nivel: number): number => {
    let ang: number;
    if (!n.filhos.length) { const fatia = (Math.max(n.pesoTotal, 1) / total) * Math.PI * 2; ang = -Math.PI / 2 + acum + fatia / 2; acum += fatia; }
    else { const as = n.filhos.map((c) => ir(c, nivel + 1)); ang = (as[0] + as[as.length - 1]) / 2; }
    const rr = (nivel / D) * o.raio;
    pos.set(n.id, { x: o.cx + Math.cos(ang) * rr, y: o.cy + Math.sin(ang) * rr, nivel, ang });
    return ang;
  };
  ir(r, 0);
  return pos;
}
