/**
 * ANIMAÇÃO MATEMÁTICA (PURO): a curva y = f(x, t), com t correndo no tempo. Calcula os quadros, a caixa de valores que
 * vale para a animação inteira (para os eixos não pularem), o caminho de cada quadro em SVG e um arquivo SVG que se
 * anima sozinho (sem script: `<animate>` troca o caminho de quadro em quadro), para abrir em navegador ou pôr em slide.
 */
import type { Funcao } from "./expressao";

export const PONTOS = 160, MIN_QUADROS = 2, MAX_QUADROS = 120, L = 640, A = 360, MARGEM = 28, TETO_Y = 1e6;
export type Janela = { xMin: number; xMax: number; tMin: number; tMax: number };
export type Caixa = { xMin: number; xMax: number; yMin: number; yMax: number };

export function conferirJanela(j: Janela): string[] {
  const o: string[] = [];
  if (![j.xMin, j.xMax, j.tMin, j.tMax].every(Number.isFinite)) o.push("os limites precisam ser números");
  else { if (j.xMax <= j.xMin) o.push("o x final precisa ser maior que o x inicial"); if (j.tMax < j.tMin) o.push("o t final não pode ser menor que o t inicial"); }
  return o;
}
/** os valores de y em PONTOS posições de x, para um t; fora do domínio (raiz de negativo, divisão por zero) vira NaN */
export function quadro(f: Funcao, j: Janela, t: number, pontos = PONTOS): number[] {
  const o: number[] = [], passo = (j.xMax - j.xMin) / (pontos - 1);
  for (let i = 0; i < pontos; i++) { const y = f({ x: j.xMin + i * passo, t }); o.push(Number.isFinite(y) && Math.abs(y) <= TETO_Y ? y : NaN); }
  return o;
}
export const tDoQuadro = (j: Janela, k: number, quadros: number): number => (quadros <= 1 ? j.tMin : j.tMin + ((j.tMax - j.tMin) * k) / (quadros - 1));
export const quadrosValidos = (n: number): number => Math.max(MIN_QUADROS, Math.min(MAX_QUADROS, Math.round(Number.isFinite(n) ? n : 48)));
export function todosOsQuadros(f: Funcao, j: Janela, quadros: number): number[][] { const n = quadrosValidos(quadros); return Array.from({ length: n }, (_, k) => quadro(f, j, tDoQuadro(j, k, n))); }

/** a caixa que serve para todos os quadros: descarta os 2% mais extremos de cada lado (uma assíntota não esmaga o resto) */
export function caixaDaAnimacao(qs: readonly number[][], j: Janela): Caixa | null {
  const ys = qs.flat().filter(Number.isFinite).sort((a, b) => a - b); if (!ys.length) return null;
  let lo = ys[Math.floor(ys.length * 0.02)], hi = ys[Math.min(ys.length - 1, Math.ceil(ys.length * 0.98))];
  if (hi - lo < 1e-9) { const m = Math.max(1, Math.abs(lo)) * 0.5; lo -= m; hi += m; }
  const folga = (hi - lo) * 0.08;
  return { xMin: j.xMin, xMax: j.xMax, yMin: lo - folga, yMax: hi + folga };
}
const n2 = (v: number) => String(Math.round(v * 100) / 100);
export const emX = (c: Caixa, x: number) => MARGEM + ((x - c.xMin) / (c.xMax - c.xMin)) * (L - 2 * MARGEM);
export const emY = (c: Caixa, y: number) => A - MARGEM - ((y - c.yMin) / (c.yMax - c.yMin)) * (A - 2 * MARGEM);
/** assíntota entre i-1 e i: a curva vinha subindo, despenca mais de 60% da altura e continua subindo (ou o inverso).
 *  Uma função que só oscila depressa (zigue-zague) não é confundida: nela o sentido muda depois do pulo. */
function ehSalto(ys: readonly number[], i: number, alto: number): boolean {
  const pulo = ys[i] - ys[i - 1]; if (Math.abs(pulo) <= alto * 0.6) return false;
  const antes = ys[i - 1] - ys[i - 2], depois = ys[i + 1] - ys[i];
  if (!Number.isFinite(antes) || !Number.isFinite(depois)) return Math.abs(pulo) > alto * 1.5;
  return Math.sign(antes) === Math.sign(depois) && Math.sign(pulo) !== Math.sign(antes);
}
/** o caminho SVG de um quadro: levanta a caneta onde a função não existe, sai da caixa ou dá um salto (assíntota) */
export function caminho(ys: readonly number[], c: Caixa): string {
  const passo = (c.xMax - c.xMin) / (ys.length - 1), alto = c.yMax - c.yMin; let d = "", caneta = false, antes = NaN;
  for (let i = 0; i < ys.length; i++) {
    const y = ys[i], fora = !Number.isFinite(y) || y < c.yMin - alto || y > c.yMax + alto, salto = caneta && ehSalto(ys, i, alto);
    if (fora) { caneta = false; continue; }
    const yy = Math.max(c.yMin - alto * 0.02, Math.min(c.yMax + alto * 0.02, y));
    d += `${caneta && !salto ? "L" : "M"}${n2(emX(c, c.xMin + i * passo))} ${n2(emY(c, yy))}`; caneta = true; antes = y;
  }
  return d;
}
/** para `<animate>` os caminhos precisam ter os mesmos comandos; quando não têm (domínio muda com t), troca-se sem interpolar */
export const mesmaForma = (ds: readonly string[]): boolean => new Set(ds.map((d) => d.replace(/[-0-9. ]+/g, ""))).size <= 1;
export function eixos(c: Caixa): { x0: number | null; y0: number | null } { return { x0: c.xMin <= 0 && c.xMax >= 0 ? emX(c, 0) : null, y0: c.yMin <= 0 && c.yMax >= 0 ? emY(c, 0) : null }; }
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** o arquivo que se anima sozinho; `segundos` = duração de uma volta. null = nada a desenhar */
export function svgAnimado(i: { formula: string; f: Funcao; janela: Janela; quadros: number; segundos: number }): string | null {
  const qs = todosOsQuadros(i.f, i.janela, i.quadros), c = caixaDaAnimacao(qs, i.janela); if (!c) return null;
  const ds = qs.map((q) => caminho(q, c)); if (ds.every((d) => !d)) return null;
  const e = eixos(c), dur = Math.max(0.5, Math.min(120, Number.isFinite(i.segundos) ? i.segundos : 6)), parado = i.janela.tMax === i.janela.tMin;
  const primeiro = ds.find((d) => d) ?? "", vals = ds.map((d) => d || "M0 0").join(";");
  return [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L} ${A}" width="${L}" height="${A}" role="img" aria-label="${esc(`Animação de y = ${i.formula}`)}">`,
    `<rect width="${L}" height="${A}" fill="#0b1220"/>`,
    e.y0 !== null ? `<line x1="${MARGEM}" x2="${L - MARGEM}" y1="${n2(e.y0)}" y2="${n2(e.y0)}" stroke="#64748b" stroke-width="1"/>` : "",
    e.x0 !== null ? `<line y1="${MARGEM}" y2="${A - MARGEM}" x1="${n2(e.x0)}" x2="${n2(e.x0)}" stroke="#64748b" stroke-width="1"/>` : "",
    `<text x="${MARGEM}" y="18" fill="#cbd5e1" font-family="monospace" font-size="13">y = ${esc(i.formula)}</text>`,
    `<text x="${MARGEM}" y="${A - 8}" fill="#94a3b8" font-family="monospace" font-size="11">x de ${n2(c.xMin)} a ${n2(c.xMax)} · y de ${n2(c.yMin)} a ${n2(c.yMax)} · t de ${n2(i.janela.tMin)} a ${n2(i.janela.tMax)}</text>`,
    `<path d="${primeiro}" fill="none" stroke="#67e8f9" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round">${parado ? "" : `<animate attributeName="d" dur="${n2(dur)}s" repeatCount="indefinite" calcMode="${mesmaForma(ds) ? "linear" : "discrete"}" values="${vals}"/>`}</path>`,
    "</svg>"].filter(Boolean).join("");
}
