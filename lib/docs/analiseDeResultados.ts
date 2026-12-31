/**
 * ANÁLISE DE RESULTADOS (PURO): a pessoa cola a tabela do experimento e recebe, por grupo, a descrição (n, média, desvio,
 * intervalo de 95%) e, entre os grupos, a comparação de médias (teste t de Welch) com o p ajustado para várias
 * comparações (Holm) e o tamanho do efeito. As contas são as de lib/agent/ciencia; aqui ficam a leitura da tabela,
 * o ajuste, o gráfico e o relatório. Não decide por ninguém: diz o que os números sustentam e o que não.
 */
import { compararMedias, descrever, type Comparacao, type Descricao } from "@/lib/agent/ciencia";
import { lerCsv, numeroDe } from "./tabela";

export const MAX_GRUPOS = 8;
export type Grupo = { nome: string; valores: number[]; d: Descricao };
export type Par = { a: string; b: string; c: Comparacao; pAjustado: number; passa: boolean };
export type Analise = { formato: "colunas" | "rotulos"; grupos: Grupo[]; pares: Par[]; avisos: string[] } | { erro: string };

const limpa = (s: string, max = 60) => String(s ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

/**
 * Dois jeitos de tabela são aceitos:
 *  - "colunas": cada coluna de números é um grupo (o nome é o cabeçalho);
 *  - "rotulos": uma coluna de texto diz o grupo e uma coluna de números traz a medida.
 */
export function analisarResultados(texto: string): Analise {
  if (typeof texto !== "string" || !texto.trim()) return { erro: "Cole a tabela com os resultados." };
  const t = lerCsv(texto.slice(0, 500_000));
  if (!t.colunas.length || !t.linhas.length) return { erro: "Não encontrei linhas de dados. A primeira linha é o cabeçalho; as medidas vêm abaixo." };
  const porColuna = t.colunas.map((nome, i) => { const celulas = t.linhas.map((l) => l[i]).filter((c) => c !== ""), nums = celulas.map(numeroDe); return { nome: limpa(nome) || `coluna ${i + 1}`, celulas, nums, numerica: celulas.length > 0 && nums.filter((n) => n !== null).length >= celulas.length * 0.8 }; });
  const numericas = porColuna.filter((c) => c.numerica), textuais = porColuna.filter((c) => !c.numerica && c.celulas.length > 0);
  const avisos: string[] = []; let brutos: { nome: string; valores: number[] }[]; let formato: "colunas" | "rotulos";
  if (textuais.length >= 1 && numericas.length === 1) {
    formato = "rotulos"; const ir = t.colunas.findIndex((_, i) => porColuna[i] === textuais[0]), iv = t.colunas.findIndex((_, i) => porColuna[i] === numericas[0]), m = new Map<string, number[]>();
    for (const l of t.linhas) { const g = limpa(l[ir]), v = numeroDe(l[iv] ?? ""); if (!g || v === null) continue; m.set(g, [...(m.get(g) ?? []), v]); }
    brutos = [...m].map(([nome, valores]) => ({ nome, valores }));
    if (textuais.length > 1) avisos.push(`Usei "${textuais[0].nome}" para separar os grupos; as outras colunas de texto ficaram de fora.`);
  } else if (numericas.length >= 1) {
    formato = "colunas"; brutos = numericas.map((c) => ({ nome: c.nome, valores: c.nums.filter((n): n is number => n !== null) }));
    const foraDeNumero = numericas.reduce((s, c) => s + c.nums.filter((n) => n === null).length, 0); if (foraDeNumero) avisos.push(`${foraDeNumero} ${foraDeNumero === 1 ? "célula não é número e foi ignorada" : "células não são número e foram ignoradas"}.`);
  } else return { erro: "Não encontrei coluna de números. Cada coluna pode ser um grupo, ou uma coluna diz o grupo e outra traz a medida." };
  if (brutos.length > MAX_GRUPOS) { avisos.push(`A tabela tem ${brutos.length} grupos; analisei os ${MAX_GRUPOS} primeiros.`); brutos = brutos.slice(0, MAX_GRUPOS); }
  const grupos: Grupo[] = [];
  for (const b of brutos) { const d = descrever(b.valores); if (d) grupos.push({ nome: b.nome, valores: b.valores, d }); }
  if (!grupos.length) return { erro: "Nenhum grupo tem medidas para analisar." };
  for (const g of grupos) { if (g.d.n < 2) avisos.push(`"${g.nome}" tem uma medida só: não dá para estimar variação nem comparar.`); else if (g.d.n < 5) avisos.push(`"${g.nome}" tem só ${g.d.n} medidas: qualquer conclusão com ele é frágil.`); }
  const pares: Par[] = [];
  for (let i = 0; i < grupos.length; i++) for (let j = i + 1; j < grupos.length; j++) { const c = compararMedias(grupos[i].valores, grupos[j].valores); if (c) pares.push({ a: grupos[i].nome, b: grupos[j].nome, c, pAjustado: c.p, passa: false }); }
  // Holm: o menor p é multiplicado pelo número de comparações, o seguinte por uma a menos, e nenhum fica abaixo do anterior
  const ordem = [...pares].sort((x, y) => x.c.p - y.c.p); let teto = 0;
  ordem.forEach((p, k) => { teto = Math.max(teto, Math.min(1, p.c.p * (ordem.length - k))); p.pAjustado = teto; p.passa = teto < 0.05; });
  if (pares.length > 1) avisos.push(`São ${pares.length} comparações na mesma tabela; o p de cada uma foi ajustado (Holm) para não achar diferença por acaso.`);
  if (grupos.length > 1 && !pares.length) avisos.push("Não deu para comparar os grupos: falta medida ou não há variação nenhuma.");
  avisos.push("O teste compara médias e supõe medidas independentes. Se as mesmas unidades foram medidas duas vezes (antes e depois), ele não é o teste certo.");
  return { formato, grupos, pares, avisos };
}

const num = (v: number, casas = 3) => (Number.isFinite(v) ? Number(v.toPrecision(casas + 1)).toLocaleString("pt-BR", { maximumFractionDigits: 6 }) : "sem valor");
export const pEmTexto = (p: number): string => (!Number.isFinite(p) ? "sem valor" : p < 0.001 ? "menor que 0,001" : p.toLocaleString("pt-BR", { maximumFractionDigits: 3, minimumFractionDigits: 3 }));
/** a frase de cada comparação, com o veredito pelo p AJUSTADO */
export function fraseDoPar(p: Par): string {
  const ad = Math.abs(p.c.d), tam = ad < 0.2 ? "desprezível" : ad < 0.5 ? "pequeno" : ad < 0.8 ? "médio" : "grande", maior = p.c.diferenca >= 0 ? p.a : p.b, menor = p.c.diferenca >= 0 ? p.b : p.a;
  // o intervalo na mesma direção da frase (maior menos menor)
  const ic: [number, number] = p.c.diferenca >= 0 ? p.c.ic95 : [-p.c.ic95[1], -p.c.ic95[0]];
  return `${maior} ficou ${num(Math.abs(p.c.diferenca))} acima de ${menor} (intervalo de 95% da diferença: ${num(ic[0])} a ${num(ic[1])}); p ajustado ${pEmTexto(p.pAjustado)}; efeito ${tam} (d = ${num(ad, 2)}). ${p.passa ? "A diferença passa no teste a 5%." : "A diferença não passa no teste a 5%: com estes dados não dá para afirmar que os grupos diferem."}`;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
/** média de cada grupo com a barra do intervalo de 95% e os pontos medidos */
export function graficoDosGrupos(grupos: readonly Grupo[]): string {
  const L = 720, A = 380, mE = 64, mD = 20, mT = 20, mB = 56, w = L - mE - mD, h = A - mT - mB;
  const todos = grupos.flatMap((g) => [...g.valores, ...(g.d.ic95 ?? [])]); let lo = Math.min(...todos), hi = Math.max(...todos);
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return "";
  if (lo === hi) { lo -= 1; hi += 1; } const folga = (hi - lo) * 0.08; lo -= folga; hi += folga;
  const y = (v: number) => mT + h - ((v - lo) / (hi - lo)) * h, passo = w / grupos.length, s: string[] = [];
  s.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L} ${A}" width="${L}" height="${A}" role="img" aria-label="Média de cada grupo com o intervalo de 95% e os pontos medidos" font-family="system-ui, sans-serif" font-size="12"><rect width="${L}" height="${A}" fill="#ffffff"/>`);
  for (let i = 0; i <= 4; i++) { const v = lo + ((hi - lo) * i) / 4, yy = y(v); s.push(`<line x1="${mE}" y1="${yy.toFixed(1)}" x2="${L - mD}" y2="${yy.toFixed(1)}" stroke="#e2e8f0"/><text x="${mE - 8}" y="${(yy + 4).toFixed(1)}" text-anchor="end" fill="#475569">${esc(num(v))}</text>`); }
  grupos.forEach((g, i) => {
    const cx = mE + passo * (i + 0.5);
    g.valores.slice(0, 400).forEach((v, k) => { const dx = (((k * 37) % 21) - 10) * Math.min(1.6, passo / 60); s.push(`<circle cx="${(cx + dx).toFixed(1)}" cy="${y(v).toFixed(1)}" r="3" fill="#0891b2" fill-opacity="0.6"/>`); });
    if (g.d.ic95) s.push(`<line x1="${cx.toFixed(1)}" y1="${y(g.d.ic95[0]).toFixed(1)}" x2="${cx.toFixed(1)}" y2="${y(g.d.ic95[1]).toFixed(1)}" stroke="#0f172a" stroke-width="2"/><line x1="${(cx - 8).toFixed(1)}" y1="${y(g.d.ic95[0]).toFixed(1)}" x2="${(cx + 8).toFixed(1)}" y2="${y(g.d.ic95[0]).toFixed(1)}" stroke="#0f172a" stroke-width="2"/><line x1="${(cx - 8).toFixed(1)}" y1="${y(g.d.ic95[1]).toFixed(1)}" x2="${(cx + 8).toFixed(1)}" y2="${y(g.d.ic95[1]).toFixed(1)}" stroke="#0f172a" stroke-width="2"/>`);
    s.push(`<rect x="${(cx - 5).toFixed(1)}" y="${(y(g.d.media) - 5).toFixed(1)}" width="10" height="10" fill="#0f172a"/><text x="${cx.toFixed(1)}" y="${A - mB + 20}" text-anchor="middle" fill="#0f172a">${esc(g.nome.slice(0, Math.max(6, Math.floor(passo / 7))))}</text><text x="${cx.toFixed(1)}" y="${A - mB + 36}" text-anchor="middle" fill="#475569">n = ${g.d.n}</text>`);
  });
  s.push(`<line x1="${mE}" y1="${mT}" x2="${mE}" y2="${mT + h}" stroke="#94a3b8"/><line x1="${mE}" y1="${mT + h}" x2="${L - mD}" y2="${mT + h}" stroke="#94a3b8"/></svg>`);
  return s.join("");
}

const md = (s: string) => s.replace(/([\\`*_[\]<>|#])/g, "\\$1");
export function relatorioEmMarkdown(a: Exclude<Analise, { erro: string }>, o: { agora?: Date } = {}): string {
  const s = ["# Análise dos resultados", "", `Feita em ${(o.agora ?? new Date()).toISOString().slice(0, 10)}, na Zaeon.`, "", "## Grupos", "", "| Grupo | n | Média | Desvio padrão | Mediana | Intervalo de 95% da média |", "|---|---|---|---|---|---|"];
  for (const g of a.grupos) s.push(`| ${md(g.nome)} | ${g.d.n} | ${num(g.d.media)} | ${g.d.n > 1 ? num(g.d.desvio) : "sem valor"} | ${num(g.d.mediana)} | ${g.d.ic95 ? `${num(g.d.ic95[0])} a ${num(g.d.ic95[1])}` : "sem valor"} |`);
  if (a.pares.length) { s.push("", "## Comparações (teste t de Welch, p ajustado por Holm)", ""); for (const p of a.pares) s.push(`- ${md(fraseDoPar(p))}`); }
  s.push("", "## O que ter em conta", ""); for (const v of a.avisos) s.push(`- ${md(v)}`);
  return s.join("\n") + "\n";
}
