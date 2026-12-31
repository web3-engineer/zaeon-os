/**
 * PAINEL DE DADOS (PURO): de uma tabela (lib/docs/tabela), os números de cima e os gráficos que fazem sentido.
 * Tudo é contado aqui, pelo código: quantas linhas, a soma e a média das colunas numéricas, e, para cada coluna de
 * texto com poucas categorias, quantas linhas por categoria e a soma da primeira coluna numérica por categoria.
 */
import { numeroDe, resumirColunas, type Tabela } from "./tabela";

export type Cartao = { nome: string; valor: string };
export type GraficoDoPainel = { titulo: string; barras: { rotulo: string; valor: number }[]; unidade?: string };
export type Painel = { cartoes: Cartao[]; graficos: GraficoDoPainel[]; avisos: string[] };
const br = (n: number): string => n.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
export const MAX_CATEGORIAS = 12;

export function painelDaTabela(t: Tabela): Painel {
  const r = resumirColunas(t), nums = r.filter((c) => c.tipo === "numero"), textos = r.filter((c) => c.tipo === "texto");
  const cartoes: Cartao[] = [{ nome: "linhas", valor: br(t.linhas.length) }, { nome: "colunas", valor: br(t.colunas.length) }];
  for (const c of nums.slice(0, 3)) if (c.tipo === "numero") cartoes.push({ nome: `${c.coluna} (soma)`, valor: br(c.soma) }, { nome: `${c.coluna} (média)`, valor: br(c.media) });
  const graficos: GraficoDoPainel[] = [], avisos: string[] = [];
  const medida = nums[0];
  for (const c of textos) {
    // um valor diferente por linha é identificador (código, nome), não categoria
    if (c.tipo !== "texto" || c.distintos < 2 || c.distintos >= c.preenchidos) continue;
    if (c.distintos > MAX_CATEGORIAS) { if (c.distintos < t.linhas.length) avisos.push(`“${c.coluna}” tem ${c.distintos} valores diferentes: categorias demais para um gráfico.`); continue; }
    const i = t.colunas.indexOf(c.coluna), cont = new Map<string, number>(), soma = new Map<string, number>(), k = medida ? t.colunas.indexOf(medida.coluna) : -1;
    for (const l of t.linhas) { const v = l[i]; if (!v) continue; cont.set(v, (cont.get(v) ?? 0) + 1); if (k >= 0) { const n = numeroDe(l[k] ?? ""); if (n !== null && n >= 0) soma.set(v, (soma.get(v) ?? 0) + n); } }
    const ord = (m: Map<string, number>) => [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([rotulo, valor]) => ({ rotulo, valor: Math.round(valor * 100) / 100 }));
    graficos.push({ titulo: `Linhas por ${c.coluna}`, barras: ord(cont) });
    if (medida && soma.size >= 2) graficos.push({ titulo: `${medida.coluna} por ${c.coluna} (soma)`, barras: ord(soma) });
    if (graficos.length >= 6) break;
  }
  const vazios = r.filter((c) => c.vazios > 0);
  if (vazios.length) avisos.push(`Há células em branco em ${vazios.map((c) => `“${c.coluna}” (${c.vazios})`).join(", ")}.`);
  return { cartoes, graficos: graficos.slice(0, 6), avisos };
}
/** o gráfico do painel no formato do bloco ```grafico do chat (a fonte é o próprio arquivo) */
export const blocoDoGrafico = (g: GraficoDoPainel, arquivo: string): string => JSON.stringify({ titulo: g.titulo, barras: g.barras, fonte: arquivo, ...(g.unidade ? { unidade: g.unidade } : {}) });
