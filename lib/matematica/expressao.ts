/**
 * EXPRESSÃO MATEMÁTICA (PURO): lê uma fórmula escrita por uma pessoa e devolve uma função. Não usa `eval` nem
 * `Function`: é um leitor por descida recursiva que só conhece números, as variáveis pedidas, pi, e, + - * / ^,
 * parênteses e uma lista fechada de funções. Aceita vírgula decimal ("1,5"), multiplicação implícita ("2x", "3(x+1)",
 * "2sen(x)") e os nomes em português (sen, tg, raiz).
 */
export type Funcao = (valores: Record<string, number>) => number;
export type Lida = { ok: true; f: Funcao; variaveis: string[] } | { ok: false; erro: string };
export const MAX_FORMULA = 300, MAX_PROFUNDIDADE = 60;

const FUNCOES: Record<string, (x: number) => number> = {
  sin: Math.sin, sen: Math.sin, cos: Math.cos, tan: Math.tan, tg: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan,
  sqrt: Math.sqrt, raiz: Math.sqrt, abs: Math.abs, exp: Math.exp, ln: Math.log, log: Math.log10, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
  floor: Math.floor, piso: Math.floor, ceil: Math.ceil, teto: Math.ceil, sinal: Math.sign,
};
const CONSTANTES: Record<string, number> = { pi: Math.PI, "π": Math.PI, e: Math.E };
type Ficha = { t: "num"; v: number } | { t: "nome"; v: string } | { t: "op"; v: string };

function fichas(texto: string): Ficha[] | string {
  const o: Ficha[] = []; let i = 0;
  while (i < texto.length) {
    const c = texto[i];
    if (/\s/.test(c)) { i++; continue; }
    if (/[0-9]/.test(c) || ((c === "." || c === ",") && /[0-9]/.test(texto[i + 1] ?? ""))) {
      let j = i; while (j < texto.length && /[0-9]/.test(texto[j])) j++;
      if ((texto[j] === "." || texto[j] === ",") && /[0-9]/.test(texto[j + 1] ?? "")) { j++; while (j < texto.length && /[0-9]/.test(texto[j])) j++; }
      o.push({ t: "num", v: Number(texto.slice(i, j).replace(",", ".")) }); i = j; continue;
    }
    if ("+-*/^(),".includes(c) || c === "·" || c === "×" || c === "÷" || c === "−") { o.push({ t: "op", v: c === "·" || c === "×" ? "*" : c === "÷" ? "/" : c === "−" ? "-" : c }); i++; continue; }
    if (/[a-zA-Zπ_À-ÿ]/.test(c)) { let j = i; while (j < texto.length && /[a-zA-Z0-9π_À-ÿ]/.test(texto[j])) j++; o.push({ t: "nome", v: texto.slice(i, j).toLowerCase() }); i = j; continue; }
    return `não entendi o símbolo “${c}”`;
  }
  return o;
}

/** lê a fórmula; `variaveis` são os nomes que ela pode usar (por exemplo ["x", "t"]) */
export function lerExpressao(texto: string, variaveis: readonly string[]): Lida {
  const t = String(texto ?? "").trim(); if (!t) return { ok: false, erro: "escreva uma fórmula" };
  if (t.length > MAX_FORMULA) return { ok: false, erro: `a fórmula passa de ${MAX_FORMULA} caracteres` };
  const fs = fichas(t); if (typeof fs === "string") return { ok: false, erro: fs };
  const vars = new Set(variaveis.map((v) => v.toLowerCase())), usadas = new Set<string>(); let p = 0, fundo = 0;
  const olha = () => fs[p], ehOp = (v: string) => { const f = fs[p]; return !!f && f.t === "op" && f.v === v; };
  class Erro extends Error {}
  const desce = <T>(g: () => T): T => { if (++fundo > MAX_PROFUNDIDADE) throw new Erro("a fórmula tem parênteses demais, um dentro do outro"); try { return g(); } finally { fundo--; } };
  const soma = (): Funcao => desce(() => {
    let a = produto();
    while (ehOp("+") || ehOp("-")) { const menos = fs[p++].v === "-", e = a, d = produto(); a = menos ? (v) => e(v) - d(v) : (v) => e(v) + d(v); }
    return a;
  });
  // começa um fator sem operador na frente ("2x", "3(x+1)", "x sen(x)") = multiplicação
  const comecaFator = () => { const f = olha(); return !!f && (f.t === "num" || f.t === "nome" || (f.t === "op" && f.v === "(")); };
  const produto = (): Funcao => {
    let a = sinal();
    for (;;) {
      if (ehOp("*") || ehOp("/")) { const div = fs[p++].v === "/", e = a, d = sinal(); a = div ? (v) => e(v) / d(v) : (v) => e(v) * d(v); }
      else if (comecaFator()) { const e = a, d = potencia(); a = (v) => e(v) * d(v); }
      else return a;
    }
  };
  const sinal = (): Funcao => { if (ehOp("-")) { p++; const a = sinal(); return (v) => -a(v); } if (ehOp("+")) { p++; return sinal(); } return potencia(); };
  const potencia = (): Funcao => { const b = atomo(); if (ehOp("^")) { p++; const e = sinal(); return (v) => Math.pow(b(v), e(v)); } return b; };   // 2^-x e -x^2 = -(x^2)
  const atomo = (): Funcao => {
    const f = fs[p]; if (!f) throw new Erro("a fórmula termina no meio");
    if (f.t === "num") { p++; const n = f.v; return () => n; }
    if (f.t === "op" && f.v === "(") { p++; const a = soma(); if (!ehOp(")")) throw new Erro("falta fechar um parêntese"); p++; return a; }
    if (f.t === "nome") {
      p++; const nome = f.v;
      if (ehOp("(") && Object.prototype.hasOwnProperty.call(FUNCOES, nome)) { p++; const a = soma(); if (!ehOp(")")) throw new Erro(`falta fechar o parêntese de ${nome}(`); p++; const g = FUNCOES[nome]; return (v) => g(a(v)); }
      if (vars.has(nome)) { usadas.add(nome); return (v) => v[nome]; }
      if (Object.prototype.hasOwnProperty.call(CONSTANTES, nome)) { const n = CONSTANTES[nome]; return () => n; }
      if (Object.prototype.hasOwnProperty.call(FUNCOES, nome)) throw new Erro(`depois de ${nome} vem um parêntese: ${nome}(…)`);
      throw new Erro(`não conheço “${nome}”; use ${[...vars].join(", ")}, pi, e, e funções como sen, cos, raiz, ln`);
    }
    throw new Erro(f.v === ")" ? "sobrou um parêntese fechando" : `não esperava “${f.v}” aqui`);
  };
  try {
    const f = soma(); if (p < fs.length) { const s = fs[p]; throw new Erro(s.t === "op" && s.v === ")" ? "sobrou um parêntese fechando" : s.t === "op" && s.v === "," ? "use ponto ou vírgula só dentro de um número" : `não esperava “${s.v}” aqui`); }
    return { ok: true, f, variaveis: [...usadas].sort() };
  } catch (e) { if (e instanceof Erro) return { ok: false, erro: e.message }; throw e; }
}
