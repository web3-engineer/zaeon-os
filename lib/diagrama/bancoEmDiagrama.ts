/**
 * BANCO DE DADOS EM DIAGRAMA (PURO): lê comandos SQL de criação de tabela (CREATE TABLE e as chaves estrangeiras de
 * ALTER TABLE) e devolve as tabelas, as colunas e as ligações, com saída em Mermaid (erDiagram) e em SVG. Não fala com
 * banco nenhum e não executa nada: só lê o texto. O resto do SQL (índices, visões, dados) fica de fora, contado no aviso.
 */
export type Coluna = { nome: string; tipo: string; chave: boolean; obrigatoria: boolean };
export type Tabela = { nome: string; colunas: Coluna[] };
export type Relacao = { de: string; coluna: string; para: string };
export type Banco = { tabelas: Tabela[]; relacoes: Relacao[] };
export const MAX_SQL = 200_000, MAX_TABELAS = 60, MAX_COLUNAS = 80, L_TABELA = 230, A_LINHA = 20, A_TITULO = 30, MOSTRA = 14, POR_FILA = 3;

const nu = (s: string) => (/(?:"[^"]+"|`[^`]+`|\[[^\]]+\]|[\w$]+)\s*$/.exec(s.trim())?.[0] ?? s).trim().replace(/^["`\[]|["`\]]$/g, "").slice(0, 60);
const semComentario = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/--[^\n]*/g, " ");
/** corta num separador só quando está fora de parênteses e de aspas */
function cortar(s: string, sep: string): string[] {
  const out: string[] = []; let nivel = 0, aspas = "", atual = "";
  for (const c of s) {
    if (aspas) { atual += c; if (c === aspas) aspas = ""; continue; }
    if (c === "'" || c === '"' || c === "`") { aspas = c; atual += c; continue; }
    if (c === "(") nivel++; else if (c === ")") nivel = Math.max(0, nivel - 1);
    if (c === sep && nivel === 0) { out.push(atual); atual = ""; } else atual += c;
  }
  out.push(atual); return out.map((x) => x.trim()).filter(Boolean);
}
const UM = String.raw`(?:"[^"]+"|\`[^\`]+\`|\[[^\]]+\]|[\w$]+)`;
const NOME = `((?:${UM}\\.)?${UM})`;
const lista = (s: string) => s.split(",").map(nu).filter(Boolean);
const FIM_DO_TIPO = /^(not|null|primary|references|default|unique|check|constraint|auto_increment|autoincrement|generated|collate|on|comment|identity)$/i;

export function lerSql(texto: string): { banco: Banco; avisos: string[] } {
  const avisos: string[] = [], tabelas: Tabela[] = [], relacoes: Relacao[] = []; let fora = 0;
  const liga = (de: string, coluna: string, para: string) => { if (!relacoes.some((r) => r.de === de && r.coluna === coluna && r.para === para)) relacoes.push({ de, coluna, para }); };
  for (const cmd of cortar(semComentario(String(texto ?? "").slice(0, MAX_SQL)), ";")) {
    const ct = new RegExp(String.raw`^create\s+(?:temp(?:orary)?\s+|unlogged\s+)?table\s+(?:if\s+not\s+exists\s+)?${NOME}\s*\(([\s\S]*)\)[^)]*$`, "i").exec(cmd);
    if (ct) {
      if (tabelas.length >= MAX_TABELAS) { if (!avisos.includes(`Só as primeiras ${MAX_TABELAS} tabelas foram lidas.`)) avisos.push(`Só as primeiras ${MAX_TABELAS} tabelas foram lidas.`); continue; }
      const nome = nu(ct[1]), colunas: Coluna[] = [], chaves = new Set<string>();
      for (let parte of cortar(ct[2], ",")) {
        parte = parte.replace(new RegExp(String.raw`^constraint\s+${NOME}\s+`, "i"), "");
        const pk = /^primary\s+key\s*\(([^)]*)\)/i.exec(parte); if (pk) { lista(pk[1]).forEach((c) => chaves.add(c)); continue; }
        const fk = new RegExp(String.raw`^foreign\s+key\s*\(([^)]*)\)\s*references\s+${NOME}`, "i").exec(parte); if (fk) { lista(fk[1]).forEach((c) => liga(nome, c, nu(fk[2]))); continue; }
        if (/^(unique|check|index|key|fulltext|exclude|like)\b/i.test(parte)) continue;
        const m = new RegExp(String.raw`^${NOME}\s*([\s\S]*)$`).exec(parte); if (!m || colunas.length >= MAX_COLUNAS) continue;
        const resto = m[2], palavras = resto.split(/\s+/).filter(Boolean), tipo: string[] = [];
        for (const p of palavras) { if (FIM_DO_TIPO.test(p)) break; tipo.push(p); }
        const col = nu(m[1]), ref = new RegExp(String.raw`\breferences\s+${NOME}`, "i").exec(resto); if (ref) liga(nome, col, nu(ref[1]));
        colunas.push({ nome: col, tipo: tipo.join(" ").replace(/\s*\(\s*/g, "(").replace(/\s*\)/g, ")").slice(0, 40), chave: /\bprimary\s+key\b/i.test(resto), obrigatoria: /\bnot\s+null\b/i.test(resto) });
      }
      for (const c of colunas) if (chaves.has(c.nome)) c.chave = true;
      if (tabelas.some((t) => t.nome === nome)) avisos.push(`A tabela ${nome} aparece mais de uma vez: fiquei com a primeira.`); else tabelas.push({ nome, colunas });
      continue;
    }
    const at = new RegExp(String.raw`^alter\s+table\s+(?:only\s+)?(?:if\s+exists\s+)?${NOME}\s+add\s+(?:constraint\s+${NOME}\s+)?foreign\s+key\s*\(([^)]*)\)\s*references\s+${NOME}`, "i").exec(cmd);
    if (at) { lista(at[3]).forEach((c) => liga(nu(at[1]), c, nu(at[4]))); continue; }
    fora++;
  }
  if (fora) avisos.push(`${fora} ${fora === 1 ? "comando ficou" : "comandos ficaram"} de fora: só a criação de tabelas e as chaves estrangeiras são lidas.`);
  const nomes = new Set(tabelas.map((t) => t.nome));
  const boas = relacoes.filter((r) => { const ok = nomes.has(r.de) && nomes.has(r.para); if (!ok) avisos.push(`A ligação de ${r.de}.${r.coluna} para ${r.para} ficou de fora: uma das tabelas não está no texto.`); return ok; });
  return { banco: { tabelas, relacoes: boas }, avisos };
}
const pl = (n: number, um: string, mais: string) => `${n} ${n === 1 ? um : mais}`;
export function resumoDoBanco(b: Banco): string {
  if (!b.tabelas.length) return "Nenhuma tabela lida ainda.";
  return `${pl(b.tabelas.length, "tabela", "tabelas")}, ${pl(b.tabelas.reduce((n, t) => n + t.colunas.length, 0), "coluna", "colunas")} e ${pl(b.relacoes.length, "ligação", "ligações")}.`;
}
const id = (s: string) => s.replace(/[^\p{L}\p{N}_]/gu, "_") || "_";
export function paraMermaid(b: Banco): string {
  const linhas = ["erDiagram"];
  for (const t of b.tabelas) { linhas.push(`  ${id(t.nome)} {`); for (const c of t.colunas) linhas.push(`    ${id(c.tipo || "sem_tipo")} ${id(c.nome)}${c.chave ? " PK" : b.relacoes.some((r) => r.de === t.nome && r.coluna === c.nome) ? " FK" : ""}`); linhas.push("  }"); }
  for (const r of b.relacoes) linhas.push(`  ${id(r.de)} }o--|| ${id(r.para)} : "${r.coluna.replace(/"/g, "'")}"`);
  return linhas.join("\n") + "\n";
}
export type Caixa = { nome: string; x: number; y: number; l: number; a: number };
export const alturaDaTabela = (t: Tabela) => A_TITULO + (Math.min(t.colunas.length, MOSTRA) + (t.colunas.length > MOSTRA ? 1 : 0)) * A_LINHA + 8;
/** tabelas em filas de três; cada fila tem a altura da tabela mais alta dela */
export function arrumar(b: Banco): { caixas: Caixa[]; l: number; a: number } {
  const caixas: Caixa[] = []; let y = 30;
  for (let i = 0; i < b.tabelas.length; i += POR_FILA) { const fila = b.tabelas.slice(i, i + POR_FILA); fila.forEach((t, j) => caixas.push({ nome: t.nome, x: 30 + j * (L_TABELA + 70), y, l: L_TABELA, a: alturaDaTabela(t) })); y += Math.max(...fila.map(alturaDaTabela)) + 60; }
  return { caixas, l: 30 + Math.min(Math.max(b.tabelas.length, 1), POR_FILA) * (L_TABELA + 70) - 40, a: Math.max(y - 30, 120) };
}
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const corta = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
export function paraSvg(b: Banco): string {
  const { caixas, l, a } = arrumar(b), por = new Map(caixas.map((c) => [c.nome, c])), o: string[] = [];
  o.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${l} ${a}" width="${l}" height="${a}" font-family="system-ui, sans-serif"><rect width="100%" height="100%" fill="#ffffff"/>`);
  o.push(`<defs><marker id="p" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#475569"/></marker></defs>`);
  for (const r of b.relacoes) {
    const de = por.get(r.de)!, ate = por.get(r.para)!; if (de === ate) continue;
    const t = b.tabelas.find((x) => x.nome === r.de)!, i = t.colunas.findIndex((c) => c.nome === r.coluna), y1 = i >= 0 && i < MOSTRA ? de.y + A_TITULO + i * A_LINHA + 14 : de.y + de.a / 2;
    const paraDireita = ate.x >= de.x, x1 = paraDireita ? de.x + de.l : de.x, x2 = ate.x === de.x ? x1 : paraDireita ? ate.x : ate.x + ate.l, y2 = ate.y + A_TITULO / 2, d = ate.x === de.x ? (paraDireita ? 40 : -40) : (x2 - x1) / 2;
    o.push(`<path d="M${x1},${y1} C${x1 + d},${y1} ${x2 - (ate.x === de.x ? -d : d)},${y2} ${x2},${y2}" fill="none" stroke="#475569" stroke-width="1.4" marker-end="url(#p)"/>`);
  }
  for (const t of b.tabelas) {
    const c = por.get(t.nome)!;
    o.push(`<rect x="${c.x}" y="${c.y}" width="${c.l}" height="${c.a}" rx="6" fill="#f8fafc" stroke="#334155" stroke-width="1.4"/><rect x="${c.x}" y="${c.y}" width="${c.l}" height="${A_TITULO}" rx="6" fill="#e2e8f0" stroke="#334155" stroke-width="1.4"/><text x="${c.x + 10}" y="${c.y + 20}" font-size="14" font-weight="700" fill="#0f172a">${esc(corta(t.nome, 26))}</text>`);
    t.colunas.slice(0, MOSTRA).forEach((col, i) => { const y = c.y + A_TITULO + i * A_LINHA + 18; o.push(`<text x="${c.x + 10}" y="${y}" font-size="12" font-weight="${col.chave ? 700 : 400}" fill="#0f172a">${esc(corta(col.nome, 18))}${col.chave ? " (chave)" : ""}</text><text x="${c.x + c.l - 10}" y="${y}" font-size="11" text-anchor="end" fill="#475569">${esc(corta(col.tipo, 14))}</text>`); });
    if (t.colunas.length > MOSTRA) o.push(`<text x="${c.x + 10}" y="${c.y + A_TITULO + MOSTRA * A_LINHA + 18}" font-size="12" fill="#475569">mais ${pl(t.colunas.length - MOSTRA, "coluna", "colunas")}</text>`);
  }
  o.push("</svg>"); return o.join("");
}
