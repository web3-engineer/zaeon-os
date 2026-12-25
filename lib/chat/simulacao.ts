/**
 * lib/chat/simulacao — o bloco ```simulacao: uma ou mais curvas y(x) com CONTROLES. Serve à física e à matemática (o que
 * acontece com o alcance se a velocidade dobra?). PURO: a conta é do parser fechado (lib/chat/expr), nunca do texto do modelo.
 *
 *   {"titulo":"Lançamento","x":{"rotulo":"Distância","unidade":"m","faixa":[0,60]},"y":{"rotulo":"Altura","unidade":"m"},
 *    "parametros":[{"nome":"v","rotulo":"Velocidade inicial","unidade":"m/s","min":5,"max":25,"valor":20}],
 *    "curvas":[{"expr":"x*tan(pi/4) - 9.8*x^2/(2*v^2*cos(pi/4)^2)","rotulo":"Trajetória"}]}
 *
 * Só passa o que mexe de verdade: todo parâmetro tem de mudar alguma curva, e as curvas têm de existir na faixa.
 */
import { compilarComVariaveis, nomeDeVariavel } from "@/lib/chat/expr";

export type Valores = Readonly<Record<string, number>>;
export type Parametro = { nome: string; rotulo: string; unidade: string; min: number; max: number; valor: number };
export type CurvaSim = { expr: string; rotulo: string; f: (x: number, v: Valores) => number };
/** "m/s^{2}" (o modelo escreve em LaTeX) → "m/s²" */
const unidadeLegivel = (u: unknown): string => txt(u, 40).replace(/\\(?:text|mathrm)\{([^}]*)\}/g, "$1").replace(/\\cdot/g, "·").replace(/\^\{?(-?\d+)\}?/g, (_, n: string) => [...n].map((c) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(c)] ?? "⁻").join("")).replace(/[$\\{}]/g, "").slice(0, 12);
export type Eixo = { rotulo: string; unidade: string; faixa: [number, number] };
export type SimulacaoSpec = { titulo: string; x: Eixo; y: Eixo; parametros: Parametro[]; curvas: CurvaSim[] };

const finito = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const txt = (v: unknown, max: number): string => (typeof v === "string" ? v.trim().slice(0, max) : "");
const faixa = (v: unknown): [number, number] | null => (Array.isArray(v) && v.length === 2 && finito(v[0]) && finito(v[1]) && v[0] < v[1] ? [v[0], v[1]] : null);
const N = 80;

export const valoresIniciais = (s: Pick<SimulacaoSpec, "parametros">): Record<string, number> => Object.fromEntries(s.parametros.map((p) => [p.nome, p.valor]));

/** a curva em pedaços: quebra onde a conta não existe */
export function tracar(c: CurvaSim, x: [number, number], v: Valores, n = 240): [number, number][][] {
  const out: [number, number][][] = [];
  let atual: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const px = x[0] + ((x[1] - x[0]) * i) / n, y = c.f(px, v);
    if (Number.isFinite(y)) atual.push([px, y]); else if (atual.length) { out.push(atual); atual = []; }
  }
  if (atual.length) out.push(atual);
  return out.filter((t) => t.length > 1);
}

export function parseSimulacao(json: string): { ok: true; spec: SimulacaoSpec } | { ok: false; erro: string } {
  const nao = (erro: string) => ({ ok: false as const, erro });
  let o: any;
  try { o = JSON.parse(json); } catch { return nao("JSON da simulação inválido"); }
  if (!o || typeof o !== "object" || Array.isArray(o)) return nao("simulação vazia");
  const parametros: Parametro[] = [];
  for (const p of (Array.isArray(o.parametros) ? o.parametros : []).slice(0, 4)) {
    const nome = txt(p?.nome, 9).toLowerCase();
    if (!nomeDeVariavel(nome)) return nao(`o nome "${txt(p?.nome, 20)}" não serve para um parâmetro (use letras minúsculas; x, e e pi já têm dono)`);
    if (parametros.some((q) => q.nome === nome)) return nao(`o parâmetro "${nome}" está repetido`);
    if (!finito(p.min) || !finito(p.max) || p.min >= p.max) return nao(`o parâmetro "${nome}" precisa de min menor que max`);
    parametros.push({ nome, rotulo: txt(p.rotulo, 40) || nome, unidade: unidadeLegivel(p.unidade), min: p.min, max: p.max, valor: finito(p.valor) ? Math.min(p.max, Math.max(p.min, p.valor)) : (p.min + p.max) / 2 });
  }
  if (!parametros.length) return nao("a simulação precisa de pelo menos um parâmetro para mexer");
  const nomes = parametros.map((p) => p.nome), curvas: CurvaSim[] = [];
  for (const c of (Array.isArray(o.curvas) ? o.curvas : []).slice(0, 3)) {
    const expr = txt(typeof c === "string" ? c : c?.expr, 300);
    if (!expr) continue;
    try { curvas.push({ expr, rotulo: txt(c?.rotulo, 40) || expr.slice(0, 40), f: compilarComVariaveis(expr, nomes) }); }
    catch (e) { return nao(`não entendi "${expr.slice(0, 60)}": ${(e as Error).message}`); }
  }
  if (!curvas.length) return nao("a simulação não tem curva");
  const x = faixa(o.x?.faixa);
  if (!x) return nao("falta a faixa do eixo x");
  const xs = Array.from({ length: N + 1 }, (_, i) => x[0] + ((x[1] - x[0]) * i) / N), base = valoresIniciais({ parametros });
  const ys = (v: Valores) => curvas.map((c) => xs.map((q) => c.f(q, v)));
  // um controle com o nome do eixo ("h" nos dois) deixa a curva reta: nada anda no desenho
  if (!curvas.some((c) => /(?<![a-z])x(?![a-z])/i.test(c.expr))) return nao("nenhuma curva usa x: escreva a grandeza do eixo como x na expressão");
  const agora = ys(base);
  if (agora.some((c) => c.filter(Number.isFinite).length < N / 5)) return nao("a curva quase não existe na faixa do eixo x");
  // todo controle tem de fazer diferença: o que não muda nada na tela ensina errado
  const todos = agora.flat();
  const tamanho = Math.max(1e-9, ...todos.filter(Number.isFinite).map(Math.abs));
  for (const p of parametros) {
    let muda = false;
    for (const fim of [p.min, p.max]) {
      const outro = ys({ ...base, [p.nome]: fim }).flat();
      if (outro.some((y, i) => Number.isFinite(y) !== Number.isFinite(todos[i]) || Math.abs(y - todos[i]) > tamanho * 1e-3)) muda = true;
    }
    if (!muda) return nao(`mexer em "${p.nome}" não muda nenhuma curva`);
  }
  // a janela do y é FIXA (senão o eixo se ajusta e a mudança some): a do modelo, ou a que cabe nos extremos dos controles
  const pedida = faixa(o.y?.faixa);
  const visivel = (f: [number, number]) => agora.some((c) => c.filter((y) => y >= f[0] && y <= f[1]).length >= N / 5);
  if (pedida && !visivel(pedida)) return nao("a curva fica fora da faixa do eixo y");
  const eixo = (e: any, f: [number, number], padrao: string): Eixo => ({ rotulo: txt(e?.rotulo, 40) || padrao, unidade: unidadeLegivel(e?.unidade), faixa: f });
  return { ok: true, spec: { titulo: txt(o.titulo, 80), x: eixo(o.x, x, "x"), y: eixo(o.y, pedida ?? faixaDoY([agora, ...parametros.flatMap((p) => [ys({ ...base, [p.nome]: p.min }), ys({ ...base, [p.nome]: p.max })])].flat(2)), "y"), parametros, curvas } };
}

/** do 2º ao 98º percentil (uma assíntota não achata o resto), com folga e o zero por perto */
function faixaDoY(ys: number[]): [number, number] {
  const o = ys.filter(Number.isFinite).sort((a, b) => a - b);
  let lo = o[Math.floor(o.length * 0.02)], hi = o[Math.ceil(o.length * 0.98) - 1];
  if (lo > 0 && lo < hi * 0.5) lo = 0;
  if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
  const folga = (hi - lo) * 0.08;
  return [lo === 0 ? 0 : lo - folga, hi + folga];
}
