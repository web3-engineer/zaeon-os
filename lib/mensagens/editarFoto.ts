/**
 * lib/mensagens/editarFoto.ts — #1026 (itens 15 a 17): as contas de girar, cortar e mudar a ordem. PURO.
 * O corte é em partes da foto JÁ girada (0 a 1): vale para qualquer tamanho, na tela e no arquivo.
 */
export type Giro = 0 | 90 | 180 | 270;
export type Corte = { x: number; y: number; l: number; a: number };
export type Edicao = { giro: Giro; corte?: Corte };
/** o que a pessoa puxa: um canto, um lado ou a moldura inteira ("meio") */
export type Alca = "no" | "n" | "ne" | "l" | "se" | "s" | "so" | "o" | "meio";

export const INTEIRA: Corte = { x: 0, y: 0, l: 1, a: 1 };
/** a moldura não fica menor que isto (parte da foto) */
export const CORTE_MIN = 0.1;

const ehInteira = (c?: Corte) => !c || (c.x < 0.002 && c.y < 0.002 && c.l > 0.996 && c.a > 0.996);
/** a edição que muda alguma coisa — ou undefined, e a foto vai como veio */
export const edicaoUtil = (e: Edicao): Edicao | undefined =>
  (e.giro || !ehInteira(e.corte) ? { giro: e.giro, ...(ehInteira(e.corte) ? {} : { corte: e.corte }) } : undefined);

/** mais um quarto de volta para a direita; o corte gira junto */
export function girar(e: Edicao | undefined): Edicao {
  const c = e?.corte;
  return { giro: (((e?.giro ?? 0) + 90) % 360) as Giro, ...(c ? { corte: { x: 1 - c.y - c.a, y: c.x, l: c.a, a: c.l } } : {}) };
}

const entre = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** puxou a alça por (dx, dy), em partes da foto: a moldura não sai da foto nem some */
export function puxar(c: Corte, alca: Alca, dx: number, dy: number): Corte {
  if (alca === "meio") return { ...c, x: entre(c.x + dx, 0, 1 - c.l), y: entre(c.y + dy, 0, 1 - c.a) };
  let x1 = c.x, y1 = c.y, x2 = c.x + c.l, y2 = c.y + c.a;
  if (alca === "no" || alca === "o" || alca === "so") x1 = entre(x1 + dx, 0, x2 - CORTE_MIN);
  if (alca === "ne" || alca === "l" || alca === "se") x2 = entre(x2 + dx, x1 + CORTE_MIN, 1);
  if (alca === "no" || alca === "n" || alca === "ne") y1 = entre(y1 + dy, 0, y2 - CORTE_MIN);
  if (alca === "so" || alca === "s" || alca === "se") y2 = entre(y2 + dy, y1 + CORTE_MIN, 1);
  return { x: x1, y: y1, l: x2 - x1, a: y2 - y1 };
}

/** o pedaço da foto girada que fica, em pixels */
export function recorte(largura: number, altura: number, e?: Edicao): { x: number; y: number; l: number; a: number } {
  const deLado = e?.giro === 90 || e?.giro === 270;
  const [L, A] = deLado ? [altura, largura] : [largura, altura];
  const c = e?.corte ?? INTEIRA;
  return { x: c.x * L, y: c.y * A, l: Math.max(1, c.l * L), a: Math.max(1, c.a * A) };
}

/** a foto `chave` vai para o lugar de `alvo`; o que não é foto (PDF) fica onde está */
export function mudarOrdem<T extends { chave: string }>(todos: readonly T[], ehFoto: (x: T) => boolean, chave: string, alvo: string): T[] {
  const fotos = todos.filter(ehFoto);
  const de = fotos.findIndex((f) => f.chave === chave), para = fotos.findIndex((f) => f.chave === alvo);
  if (de < 0 || para < 0 || de === para) return [...todos];
  const [f] = fotos.splice(de, 1);
  fotos.splice(para, 0, f!);
  return todos.map((x) => (ehFoto(x) ? fotos.shift()! : x));
}
