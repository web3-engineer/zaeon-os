/**
 * MAPA DO CÓDIGO (PURO): lê a saída de `git ls-files` e monta o mapa que um agente, ou uma pessoa nova no projeto, usa
 * para se localizar: as pastas principais com quantos arquivos têm, as linguagens, onde estão os testes e quais pastas
 * de código não têm nenhum. Sai em Markdown, para pôr na documentação. Só olha nomes de arquivo, nunca o conteúdo:
 * não diz o que o código faz nem acha código morto.
 */
export const COMANDO = "git ls-files";
export const MAX_ENTRADA = 3_000_000, MAX_ARQUIVOS = 60_000;
export type Pasta = { caminho: string; arquivos: number; testes: number; codigo: number; subpastas: Pasta[] };
export type MapaDoCodigo = { arquivos: number; pastas: Pasta[]; soltos: number; linguagens: [string, number][]; semTeste: string[]; cortado: boolean };

const LINGUAGEM: Record<string, string> = { ts: "TypeScript", tsx: "TypeScript (telas)", js: "JavaScript", jsx: "JavaScript (telas)", mjs: "JavaScript", cjs: "JavaScript", py: "Python", rs: "Rust", go: "Go", java: "Java", kt: "Kotlin", swift: "Swift", rb: "Ruby", php: "PHP", c: "C", h: "C", cpp: "C++", cs: "C#", sql: "SQL", sh: "Shell", css: "CSS", scss: "CSS", html: "HTML", md: "Markdown", mdx: "Markdown", json: "JSON", yml: "YAML", yaml: "YAML", toml: "TOML", prisma: "Prisma", glsl: "GLSL", svg: "SVG" };
const CODIGO = new Set(["ts", "tsx", "js", "jsx", "mjs", "cjs", "py", "rs", "go", "java", "kt", "swift", "rb", "php", "c", "cpp", "cs"]);
const ext = (c: string) => { const n = c.slice(c.lastIndexOf("/") + 1), i = n.lastIndexOf("."); return i > 0 ? n.slice(i + 1).toLowerCase() : ""; };
export const ehTeste = (c: string): boolean => /(^|\/)(__tests__|tests?|spec|e2e)\//i.test(c) || /\.(test|spec)\.[a-z]+$/i.test(c) || /(^|\/)test_[^/]+\.py$|_test\.(py|go)$/i.test(c);

export function lerArquivos(texto: string): { caminhos: string[]; cortado: boolean } {
  const bruto = String(texto ?? ""), vistos = new Set<string>();
  for (const l of bruto.slice(0, MAX_ENTRADA).split(/\r?\n/)) { const c = l.trim().replace(/^"|"$/g, "").replace(/^\.\//, ""); if (!c || c.length > 400 || /[\u0000-\u001f]/.test(c) || c.startsWith("/") || /(^|\/)\.\.(\/|$)/.test(c) || /\s{2,}|^[A-Z?!]{1,2}\s/.test(c)) continue; if (vistos.size >= MAX_ARQUIVOS) break; vistos.add(c); }
  return { caminhos: [...vistos], cortado: bruto.length > MAX_ENTRADA || vistos.size >= MAX_ARQUIVOS };
}

export function mapaDoCodigo(texto: string, o: { maxPastas?: number; maxSub?: number } = {}): MapaDoCodigo {
  const { caminhos, cortado } = lerArquivos(texto), maxPastas = o.maxPastas ?? 14, maxSub = o.maxSub ?? 8;
  const novo = (caminho: string): Pasta => ({ caminho, arquivos: 0, testes: 0, codigo: 0, subpastas: [] }), topo = new Map<string, Pasta>(), sub = new Map<string, Pasta>(), ling = new Map<string, number>(); let soltos = 0;
  for (const c of caminhos) {
    const p = c.split("/"), e = ext(c), t = ehTeste(c), cod = CODIGO.has(e); const l = LINGUAGEM[e]; if (l) ling.set(l, (ling.get(l) ?? 0) + 1);
    if (p.length === 1) { soltos++; continue; }
    const soma = (m: Map<string, Pasta>, k: string) => { let x = m.get(k); if (!x) m.set(k, (x = novo(k))); x.arquivos++; if (t) x.testes++; if (cod) x.codigo++; };
    soma(topo, p[0]); if (p.length > 2) soma(sub, `${p[0]}/${p[1]}`);
  }
  const ordem = (a: Pasta, b: Pasta) => b.arquivos - a.arquivos || a.caminho.localeCompare(b.caminho), pastas = [...topo.values()].sort(ordem).slice(0, maxPastas);
  for (const p of pastas) p.subpastas = [...sub.values()].filter((s) => s.caminho.startsWith(`${p.caminho}/`)).sort(ordem).slice(0, maxSub);
  // pasta de código sem teste: pelo menos 5 arquivos de código e nenhum teste dentro (nem a pasta sendo, ela mesma, de testes)
  const semTeste = [...sub.values(), ...[...topo.values()].filter((p) => ![...sub.keys()].some((k) => k.startsWith(`${p.caminho}/`)))].filter((p) => p.codigo >= 5 && p.testes === 0 && !ehTeste(`${p.caminho}/x`)).sort((a, b) => b.codigo - a.codigo || a.caminho.localeCompare(b.caminho)).slice(0, 15).map((p) => p.caminho);
  return { arquivos: caminhos.length, pastas, soltos, linguagens: [...ling].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 10), semTeste, cortado };
}

const cod = (s: string) => `\`${s.replace(/[\u0000-\u001f`]+/g, " ")}\``, n = (q: number, um: string, mais: string) => `${q} ${q === 1 ? um : mais}`;
export function mapaEmTexto(m: MapaDoCodigo, o: { agora?: Date } = {}): string {
  if (!m.arquivos) return "";
  const s = ["## Mapa do código", "", `Gerado em ${(o.agora ?? new Date()).toISOString().slice(0, 10)} a partir de ${n(m.arquivos, "arquivo", "arquivos")} sob controle de versão${m.cortado ? " (a lista é longa; li só o começo)" : ""}. Vem só dos nomes dos arquivos: mostra onde as coisas estão, não o que fazem.`, ""];
  if (m.linguagens.length) s.push("### Linguagens", "", ...m.linguagens.map(([l, q]) => `- ${l}: ${n(q, "arquivo", "arquivos")}`), "");
  if (m.pastas.length) { s.push("### Pastas", ""); for (const p of m.pastas) { s.push(`- ${cod(`${p.caminho}/`)}: ${n(p.arquivos, "arquivo", "arquivos")}${p.testes ? `, ${n(p.testes, "de teste", "de teste")}` : ""}`); for (const f of p.subpastas) s.push(`  - ${cod(`${f.caminho}/`)}: ${f.arquivos}${f.testes ? ` (${f.testes} de teste)` : ""}`); } if (m.soltos) s.push(`- Na raiz: ${n(m.soltos, "arquivo", "arquivos")}`); s.push(""); }
  if (m.semTeste.length) s.push("### Pastas de código sem nenhum teste", "", "Pelo nome dos arquivos. Antes de mexer nelas, confira à mão.", "", ...m.semTeste.map((p) => `- ${cod(`${p}/`)}`), "");
  return s.join("\n");
}
