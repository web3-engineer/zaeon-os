/**
 * TRABALHO PARALELO EM WORKTREES (PURO): a pessoa lista as tarefas, uma por linha ("nome: caminho, pasta/, src/*.ts"),
 * e sai: quem mexe no mesmo lugar (mesmo arquivo, ou pasta que contém o outro), as rodadas (tarefas da mesma rodada não
 * se tocam e podem correr juntas; quem colide fica para a rodada seguinte, depois de juntar a anterior) e os comandos
 * `git worktree add` de cada uma. Só monta o plano e os comandos: não cria worktree, não inicia agente e não vê os
 * arquivos de verdade; a colisão é pelo que foi declarado. Nomes e ramo base são reduzidos a letras seguras antes de
 * entrar num comando.
 */
export const MAX_ENTRADA = 100_000, MAX_TAREFAS = 60, MAX_CAMINHOS = 80;
export type Tarefa = { nome: string; slug: string; caminhos: string[]; linha: number };
export type Colisao = { a: string; b: string; onde: string[] };
export type PlanoDeWorktrees = { tarefas: Tarefa[]; colisoes: Colisao[]; rodadas: string[][]; comandos: { slug: string; criar: string; remover: string }[]; avisos: string[] };

const slugDe = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
/** Reduz um caminho declarado ao trecho fixo: "src/*.ts" vira a pasta "src/"; barras e "./" normalizados. */
export function raiz(c: string): string {
  let t = c.trim().replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/{2,}/g, "/"); const i = t.search(/[*?[{]/);
  if (i >= 0) { t = t.slice(0, i); t = t.includes("/") ? t.slice(0, t.lastIndexOf("/") + 1) : ""; }
  return t.slice(0, 300);
}
/** Dois caminhos se tocam se são iguais, se um é pasta do outro, ou se um deles é o repositório inteiro (""). */
export const seTocam = (a: string, b: string): boolean => { if (a === "" || b === "" || a === b) return true; const pa = a.endsWith("/") ? a : a + "/", pb = b.endsWith("/") ? b : b + "/"; return b.startsWith(pa) || a.startsWith(pb); };
export function lerTarefas(texto: string): { tarefas: Tarefa[]; avisos: string[] } {
  const tarefas: Tarefa[] = [], avisos: string[] = [], usados = new Set<string>();
  String(texto ?? "").slice(0, MAX_ENTRADA).split(/\r?\n/).forEach((l, i) => {
    const t = l.trim(); if (!t || t.startsWith("#")) return; const d = t.indexOf(":"), nome = (d < 0 ? t : t.slice(0, d)).replace(/[\u0000-\u001f]+/g, " ").trim().slice(0, 80);
    let slug = slugDe(nome); if (!slug) { avisos.push(`Linha ${i + 1}: a tarefa precisa de um nome com letras ou números.`); return; }
    if (tarefas.length >= MAX_TAREFAS) { if (tarefas.length === MAX_TAREFAS && !avisos.some((a) => a.startsWith("São tarefas demais"))) avisos.push(`São tarefas demais; li as primeiras ${MAX_TAREFAS}.`); return; }
    for (let k = 2; usados.has(slug); k++) slug = `${slugDe(nome)}-${k}`; usados.add(slug);
    const caminhos = d < 0 ? [] : [...new Set(t.slice(d + 1).split(/[,;]/).map((c) => c.trim()).filter(Boolean).map(raiz))].slice(0, MAX_CAMINHOS);
    if (!caminhos.length) avisos.push(`${nome} não diz em que arquivos mexe; não tenho como saber se colide com as outras.`);
    else if (caminhos.includes("")) avisos.push(`${nome} declara o repositório inteiro, então colide com todas as outras.`);
    tarefas.push({ nome, slug, caminhos, linha: i + 1 });
  });
  return { tarefas, avisos };
}
const seguro = (s: string, padrao: string) => (/^[A-Za-z0-9][A-Za-z0-9._/-]{0,79}$/.test(s) && !s.includes("..") ? s : padrao);
export function planoDeWorktrees(texto: string, o: { base?: string; prefixo?: string; pasta?: string } = {}): PlanoDeWorktrees | null {
  const { tarefas, avisos } = lerTarefas(texto); if (!tarefas.length) return avisos.length ? { tarefas, colisoes: [], rodadas: [], comandos: [], avisos } : null;
  const base = seguro(String(o.base ?? "").trim(), "main"), prefixo = seguro(String(o.prefixo ?? "").trim().replace(/\/+$/, ""), "agente"), pasta = slugDe(String(o.pasta ?? "")) || "repo";
  if (o.base?.trim() && base !== o.base.trim()) avisos.push("O ramo base tinha caracteres que não cabem num comando; usei main."); if (o.prefixo?.trim() && prefixo !== o.prefixo.trim().replace(/\/+$/, "")) avisos.push("O prefixo dos ramos tinha caracteres que não cabem num comando; usei agente.");
  const colisoes: Colisao[] = [], vizinhos = new Map<string, Set<string>>(tarefas.map((t) => [t.slug, new Set<string>()]));
  for (let i = 0; i < tarefas.length; i++) for (let j = i + 1; j < tarefas.length; j++) {
    const A = tarefas[i], B = tarefas[j], onde = [...new Set(A.caminhos.flatMap((a) => B.caminhos.filter((b) => seTocam(a, b)).map((b) => (a === "" || b === "" ? "o repositório inteiro" : a.length <= b.length ? a : b))))];
    if (onde.length) { colisoes.push({ a: A.nome, b: B.nome, onde }); vizinhos.get(A.slug)!.add(B.slug); vizinhos.get(B.slug)!.add(A.slug); }
  }
  const rodadas: string[][] = [], slugs: string[][] = [];
  for (const t of tarefas) { let r = slugs.findIndex((s) => !s.some((x) => vizinhos.get(t.slug)!.has(x))); if (r < 0) { r = slugs.length; slugs.push([]); rodadas.push([]); } slugs[r].push(t.slug); rodadas[r].push(t.nome); }
  const comandos = tarefas.map((t) => ({ slug: t.slug, criar: `git worktree add ../${pasta}-${t.slug} -b ${prefixo}/${t.slug} ${base}`, remover: `git worktree remove ../${pasta}-${t.slug}` }));
  return { tarefas, colisoes, rodadas, comandos, avisos };
}
export function planoEmTexto(p: PlanoDeWorktrees): string {
  const l: string[] = [], porSlug = new Map(p.tarefas.map((t, i) => [t.nome, p.comandos[i]]));
  p.rodadas.forEach((r, i) => { l.push(`# Rodada ${i + 1}: ${r.join(", ")}${i ? " (depois de juntar a rodada anterior ao ramo base)" : ""}`); for (const nome of r) l.push(porSlug.get(nome)!.criar); l.push(""); });
  if (p.colisoes.length) l.push("# Mexem no mesmo lugar:", ...p.colisoes.map((c) => `# ${c.a} e ${c.b}: ${c.onde.join(", ")}`), "");
  l.push("# Ao terminar:", ...p.comandos.map((c) => c.remover));
  return l.join("\n") + "\n";
}
