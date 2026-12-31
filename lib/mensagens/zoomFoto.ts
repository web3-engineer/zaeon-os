/**
 * lib/mensagens/zoomFoto.ts — #1026 (itens 1, 10 e 11): as contas da foto aberta. PURO.
 *
 * Antes a área crescia e a rolagem ficava no canto: a foto fugia da tela. Agora a foto fica presa ao centro: `x` e `y`
 * são o quanto ela está deslocada dele (px), e nunca passam do que sobra dela para fora da tela.
 */
export type Vista = { z: number; x: number; y: number };
export type Tamanho = { l: number; a: number };
export type Ponto = { x: number; y: number };

/** os degraus dos botões + e − */
export const DEGRAUS = [1, 1.5, 2, 3, 4] as const;
export const ZOOM_MAX = 4;
/** o zoom do toque duplo */
export const ZOOM_TOQUE_DUPLO = 2.5;
export const PARADA: Vista = { z: 1, x: 0, y: 0 };

/** o tamanho da foto inteira dentro da caixa, sem zoom (como o object-contain) */
export function encaixar(foto: Tamanho, caixa: Tamanho): Tamanho {
  if (!foto.l || !foto.a || !caixa.l || !caixa.a) return caixa;
  const k = Math.min(caixa.l / foto.l, caixa.a / foto.a);
  return { l: foto.l * k, a: foto.a * k };
}

/** segura o zoom entre 1 e o máximo, e a foto dentro da tela (a que cabe fica no centro) */
export function segurar(v: Vista, foto: Tamanho, caixa: Tamanho): Vista {
  const z = Math.min(ZOOM_MAX, Math.max(1, v.z));
  const f = encaixar(foto, caixa);
  const limite = (sobra: number, d: number) => { const m = Math.max(0, sobra / 2); return Math.min(m, Math.max(-m, d)) || 0; };
  return { z, x: limite(f.l * z - caixa.l, v.x), y: limite(f.a * z - caixa.a, v.y) };
}

/** muda o zoom deixando parado o ponto `p` (medido a partir do centro da caixa) */
export function zoomEm(v: Vista, z: number, p: Ponto, foto: Tamanho, caixa: Tamanho): Vista {
  const novo = Math.min(ZOOM_MAX, Math.max(1, z));
  const k = novo / v.z;
  return segurar({ z: novo, x: p.x - (p.x - v.x) * k, y: p.y - (p.y - v.y) * k }, foto, caixa);
}

/** o próximo degrau dos botões, a partir de qualquer zoom */
export function degrau(z: number, para: 1 | -1): number {
  return para === 1 ? DEGRAUS.find((d) => d > z + 0.01) ?? ZOOM_MAX : [...DEGRAUS].reverse().find((d) => d < z - 0.01) ?? 1;
}

/** soltou o dedo: foi longe (um quinto da tela) ou rápido o bastante para trocar de foto? -1 = a de antes, 1 = a próxima */
export function passou(dx: number, ms: number, largura: number): -1 | 0 | 1 {
  const longe = Math.abs(dx) > Math.max(48, largura * 0.2);
  const rapido = Math.abs(dx) > 24 && Math.abs(dx) / Math.max(1, ms) > 0.45;
  return longe || rapido ? (dx < 0 ? 1 : -1) : 0;
}
