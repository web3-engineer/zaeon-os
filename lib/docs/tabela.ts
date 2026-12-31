/**
 * TABELA EM ARQUIVO (PURO): ler CSV/TSV, resumir cada coluna e virar Markdown que a IA lê.
 * Os números do resumo são apurados aqui, pelo código, nunca digitados pelo modelo.
 */
export type Tabela = { colunas: string[]; linhas: string[][]; separador: string };
export const MAX_LINHAS = 20_000;

const conta = (l: string, s: string): number => { let n = 0, aspas = false; for (const c of l) { if (c === '"') aspas = !aspas; else if (c === s && !aspas) n++; } return n; };
/** o separador que mais aparece na primeira linha: vírgula, ponto e vírgula ou tab */
export function separadorDe(texto: string): string {
  const l = texto.split(/\r?\n/).find((x) => x.trim()) ?? "";
  return [",", ";", "\t"].map((s) => [s, conta(l, s)] as const).sort((a, b) => b[1] - a[1])[0][0];
}
/** CSV com aspas, aspas dobradas e quebra de linha dentro de campo */
export function lerCsv(texto: string, separador = separadorDe(texto)): Tabela {
  const t = texto.replace(/^\uFEFF/, "");
  const linhas: string[][] = []; let campo = "", linha: string[] = [], aspas = false;
  const fecha = () => { linha.push(campo); campo = ""; if (linha.some((c) => c.trim())) linhas.push(linha); linha = []; };
  for (let i = 0; i < t.length && linhas.length <= MAX_LINHAS; i++) {
    const c = t[i];
    if (aspas) { if (c === '"') { if (t[i + 1] === '"') { campo += '"'; i++; } else aspas = false; } else campo += c; }
    else if (c === '"' && !campo) aspas = true;
    else if (c === separador) { linha.push(campo); campo = ""; }
    else if (c === "\n") fecha();
    else if (c !== "\r") campo += c;
  }
  if (campo || linha.length) fecha();
  const cab = (linhas.shift() ?? []).map((c, i) => c.trim() || `coluna ${i + 1}`);
  return { colunas: cab, linhas: linhas.map((l) => cab.map((_, i) => (l[i] ?? "").trim())), separador };
}

/** "1.234,56" e "1,234.56" e "12%" viram número; texto vira null */
export function numeroDe(v: string): number | null {
  let s = v.trim().replace(/[%\s]|R\$|US\$|\$|€/g, "");
  if (!s || !/^[-+]?[\d.,]+$/.test(s)) return null;
  const v1 = s.lastIndexOf(","), p1 = s.lastIndexOf(".");
  if (v1 >= 0 && p1 >= 0) s = v1 > p1 ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  else if (v1 >= 0) s = /^[-+]?\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, "") : s.replace(",", ".");
  else if (/^[-+]?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
export type ResumoColuna =
  | { coluna: string; tipo: "numero"; preenchidos: number; vazios: number; minimo: number; maximo: number; media: number; mediana: number; soma: number }
  | { coluna: string; tipo: "texto"; preenchidos: number; vazios: number; distintos: number; maisComuns: { valor: string; vezes: number }[] };
const arred = (n: number): number => Math.round(n * 1000) / 1000;
/** número quando 90% ou mais dos preenchidos são número; senão texto, com os valores mais comuns */
export function resumirColunas(t: Tabela): ResumoColuna[] {
  return t.colunas.map((coluna, i) => {
    const vals = t.linhas.map((l) => l[i] ?? "").filter((v) => v !== "");
    const vazios = t.linhas.length - vals.length;
    const nums = vals.map(numeroDe).filter((n): n is number => n != null);
    if (vals.length && nums.length >= vals.length * 0.9) {
      const o = [...nums].sort((a, b) => a - b), soma = o.reduce((s, n) => s + n, 0), m = Math.floor(o.length / 2);
      return { coluna, tipo: "numero", preenchidos: nums.length, vazios, minimo: o[0], maximo: o[o.length - 1], media: arred(soma / o.length), mediana: arred(o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2), soma: arred(soma) };
    }
    const por = new Map<string, number>();
    for (const v of vals) por.set(v, (por.get(v) ?? 0) + 1);
    return { coluna, tipo: "texto", preenchidos: vals.length, vazios, distintos: por.size, maisComuns: [...por.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 5).map(([valor, vezes]) => ({ valor, vezes })) };
  });
}
const cel = (v: string): string => v.replace(/\|/g, "\\|").replace(/\s*\n\s*/g, " ");
const br = (n: number): string => n.toLocaleString("pt-BR", { maximumFractionDigits: 3 });
/** o arquivo como Markdown: o resumo de cada coluna (apurado aqui) e as primeiras linhas */
export function tabelaEmMarkdown(nome: string, t: Tabela, amostra = 40): string {
  const r = resumirColunas(t);
  const resumo = r.map((c) => c.tipo === "numero"
    ? `- **${c.coluna}** (número): ${c.preenchidos} valores, de ${br(c.minimo)} a ${br(c.maximo)}, média ${br(c.media)}, mediana ${br(c.mediana)}, soma ${br(c.soma)}${c.vazios ? `, ${c.vazios} em branco` : ""}`
    : `- **${c.coluna}** (texto): ${c.preenchidos} valores, ${c.distintos} diferentes${c.maisComuns.length ? `; mais comuns: ${c.maisComuns.map((m) => `${m.valor} (${m.vezes})`).join(", ")}` : ""}${c.vazios ? `, ${c.vazios} em branco` : ""}`);
  const linhas = t.linhas.slice(0, amostra);
  return [`# ${nome}`, "", `Tabela com ${t.linhas.length} linhas e ${t.colunas.length} colunas. Os números abaixo foram calculados pelo sistema sobre o arquivo inteiro.`, "", "## Resumo das colunas", "", ...resumo, "", `## ${t.linhas.length > amostra ? `Primeiras ${amostra} linhas` : "Linhas"}`, "",
    `| ${t.colunas.map(cel).join(" | ")} |`, `| ${t.colunas.map(() => "---").join(" | ")} |`, ...linhas.map((l) => `| ${l.map(cel).join(" | ")} |`), ""].join("\n");
}
