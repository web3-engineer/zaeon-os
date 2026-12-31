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

/** O QUE UM NÚMERO É: nem toda coluna numérica se soma. Código (id, CEP, matrícula) não é quantidade; ano é época; taxa (%, média,
 *  preço unitário) tem média mas a soma não quer dizer nada. Só "medida" entra em soma e em gráfico de soma. */
export type Natureza = "medida" | "taxa" | "ano" | "codigo";
const semAcento = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const RE_CODIGO = /(^|[^a-z])(id|cod|codigo|cep|cpf|cnpj|rg|matricula|telefone|fone|celular|protocolo|sku|isbn|ordem|n(?=[º°.])|no|num|numero)([^a-z]|$)/;
const RE_ANO = /(^|[^a-z])(ano|year|safra|exercicio)([^a-z]|$)/;
const RE_TAXA = /%|(^|[^a-z])(taxa|percentual|porcentagem|pct|media|indice|nota|preco|unitario|idade|temperatura|densidade|latitude|longitude)([^a-z]|$)/;
export function naturezaDoNumero(coluna: string, valores: readonly number[]): Natureza {
  const nome = semAcento(coluna), inteiros = valores.length > 0 && valores.every(Number.isInteger);
  if (RE_ANO.test(nome) || (inteiros && valores.length >= 3 && valores.every((v) => v >= 1800 && v <= 2100))) return "ano";
  if (RE_CODIGO.test(nome)) return "codigo";
  // inteiros todos diferentes e em fila (1, 2, 3… ou 1001, 1002…) são numeração de linha, não quantidade
  if (inteiros && valores.length >= 4 && new Set(valores).size === valores.length && Math.max(...valores) - Math.min(...valores) === valores.length - 1) return "codigo";
  return RE_TAXA.test(nome) ? "taxa" : "medida";
}
export function painelDaTabela(t: Tabela): Painel {
  const r = resumirColunas(t), nums = r.filter((c) => c.tipo === "numero"), textos = r.filter((c) => c.tipo === "texto");
  const cartoes: Cartao[] = [{ nome: "linhas", valor: br(t.linhas.length) }, { nome: "colunas", valor: br(t.colunas.length) }];
  const natureza = new Map(nums.map((c) => { const i = t.colunas.indexOf(c.coluna); return [c.coluna, naturezaDoNumero(c.coluna, t.linhas.map((l) => numeroDe(l[i] ?? "")).filter((v): v is number => v !== null))] as const; }));
  let postos = 0;
  for (const c of nums) {
    if (c.tipo !== "numero" || postos >= 3) continue; const n = natureza.get(c.coluna);
    if (n === "codigo") continue; postos++;
    if (n === "ano") cartoes.push({ nome: c.coluna, valor: c.minimo === c.maximo ? String(c.minimo) : `${c.minimo} a ${c.maximo}` });
    else if (n === "taxa") cartoes.push({ nome: `${c.coluna} (média)`, valor: br(c.media) });
    else cartoes.push({ nome: `${c.coluna} (soma)`, valor: br(c.soma) }, { nome: `${c.coluna} (média)`, valor: br(c.media) });
  }
  const graficos: GraficoDoPainel[] = [], avisos: string[] = [];
  const medida = nums.find((c) => natureza.get(c.coluna) === "medida");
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

/** DE ONDE VÊM OS NÚMEROS (origem da figura e da tabela): o arquivo, uma impressão digital do conteúdo, como cada coluna foi lida
 *  e a receita para refazer cada gráfico à mão. Quem recebe o painel consegue conferir e repetir. */
export type OrigemDoPainel = { arquivo: string; impressao: string; linhas: number; colunas: { coluna: string; lidaComo: string; uso: string }[]; receitas: { grafico: string; como: string }[] };
/** FNV-1a de 32 bits em hexadecimal: curta, igual para o mesmo texto, sem depender de nada do aparelho */
export function impressaoDoTexto(texto: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) { h ^= texto.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, "0");
}
const USO: Record<Natureza, string> = { medida: "quantidade: entra em soma e média", taxa: "taxa ou valor por unidade: só a média", ano: "ano: mostrado como período, sem soma", codigo: "código ou numeração: fica de fora das contas" };
export function origemDoPainel(t: Tabela, arquivo: string, texto: string): OrigemDoPainel {
  const p = painelDaTabela(t), r = resumirColunas(t);
  const colunas = r.map((c) => {
    if (c.tipo !== "numero") return { coluna: c.coluna, lidaComo: `texto, ${c.distintos} ${c.distintos === 1 ? "valor diferente" : "valores diferentes"}`, uso: p.graficos.some((g) => g.titulo.endsWith(` por ${c.coluna}`) || g.titulo.includes(` por ${c.coluna} (`)) ? "categoria dos gráficos" : "não entrou em gráfico" };
    const i = t.colunas.indexOf(c.coluna), n = naturezaDoNumero(c.coluna, t.linhas.map((l) => numeroDe(l[i] ?? "")).filter((v): v is number => v !== null));
    return { coluna: c.coluna, lidaComo: `número, ${c.preenchidos} ${c.preenchidos === 1 ? "célula preenchida" : "células preenchidas"}${c.vazios ? ` e ${c.vazios} em branco` : ""}`, uso: USO[n] };
  });
  const receitas = p.graficos.map((g) => { const soma = /^(.*) por (.*) \(soma\)$/.exec(g.titulo), cont = /^Linhas por (.*)$/.exec(g.titulo);
    return { grafico: g.titulo, como: soma ? `Agrupe as linhas por “${soma[2]}” e some “${soma[1]}” em cada grupo; células em branco não entram.` : cont ? `Conte as linhas de cada valor de “${cont[1]}”.` : "Feito a partir das linhas do arquivo." }; });
  return { arquivo, impressao: impressaoDoTexto(texto), linhas: t.linhas.length, colunas, receitas };
}
