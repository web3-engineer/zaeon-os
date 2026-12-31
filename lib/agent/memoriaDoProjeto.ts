/**
 * MEMÓRIA DO PROJETO A PARTIR DO HISTÓRICO (PURO): lê a saída de um `git log` e monta o que um agente precisa saber
 * antes de mexer no repositório: como os commits são escritos, em que áreas o trabalho se concentra, quais arquivos
 * mudam mais, quais mudam juntos e o que esteve em foco por último. Sai em Markdown, para colar no CLAUDE.md ou AGENTS.md.
 * É estatística do histórico, não leitura do código: diz onde se mexe, não por quê. Nada sai do aparelho.
 */
export const COMANDO = `git log -n 400 --date=short --numstat --pretty=format:'@@%h|%ad|%an|%s'`;
export const MAX_ENTRADA = 2_000_000;
export type Commit = { id: string; dia: string; autor: string; assunto: string; arquivos: { caminho: string; mais: number; menos: number }[] };
export type MemoriaDoProjeto = {
  commits: number; periodo: [string, string] | null; autores: number;
  /** quantos seguem "tipo(escopo): assunto" */
  convencionais: number; tipos: [string, number][]; escopos: [string, number][];
  pastas: [string, number][]; arquivos: [string, number][]; juntos: { a: string; b: string; vezes: number }[];
  recente: { desde: string; escopos: [string, number][]; pastas: [string, number][] } | null; idioma: "pt" | "en" | null;
};

/** renomeações do numstat: "a/{velho => novo}/c" e "velho => novo" ficam com o nome novo */
const nomeNovo = (c: string) => c.replace(/\{[^{}]*? => ([^{}]*?)\}/g, "$1").replace(/^.* => /, "").replace(/\/{2,}/g, "/");
export function lerGitLog(texto: string): Commit[] {
  const commits: Commit[] = []; let atual: Commit | null = null;
  for (const l of String(texto ?? "").slice(0, MAX_ENTRADA).split(/\r?\n/)) {
    if (l.startsWith("@@")) { const [id = "", dia = "", autor = "", ...resto] = l.slice(2).split("|"); atual = { id: id.trim().slice(0, 40), dia: /^\d{4}-\d{2}-\d{2}$/.test(dia.trim()) ? dia.trim() : "", autor: autor.trim().slice(0, 80), assunto: resto.join("|").trim().slice(0, 300), arquivos: [] }; commits.push(atual); continue; }
    const m = /^(\d+|-)\t(\d+|-)\t(.+)$/.exec(l); if (m && atual) atual.arquivos.push({ caminho: nomeNovo(m[3].trim()).slice(0, 300), mais: m[1] === "-" ? 0 : Number(m[1]), menos: m[2] === "-" ? 0 : Number(m[2]) });
  }
  return commits;
}
const conta = (itens: string[]): [string, number][] => { const m = new Map<string, number>(); for (const i of itens) if (i) m.set(i, (m.get(i) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])); };
const pastaDe = (c: string) => { const p = c.split("/"); return p.length === 1 ? "(raiz)" : p.slice(0, Math.min(2, p.length - 1)).join("/"); };
const CONV = /^([a-z]+)(?:\(([^)]+)\))?!?:\s+\S/;
const RUIDO = /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|Cargo\.lock|poetry\.lock|go\.sum)$|\.(snap|min\.js|map)$/;

export function memoriaDoProjeto(commits: Commit[]): MemoriaDoProjeto {
  const dias = commits.map((c) => c.dia).filter(Boolean).sort(), conv = commits.map((c) => CONV.exec(c.assunto)).filter((m): m is RegExpExecArray => !!m);
  const tocados = (c: Commit) => [...new Set(c.arquivos.map((a) => a.caminho).filter((a) => !RUIDO.test(a)))];
  const pares = new Map<string, number>(), vezes = new Map<string, number>();
  for (const c of commits) { const fs = tocados(c); for (const f of fs) vezes.set(f, (vezes.get(f) ?? 0) + 1); if (fs.length < 2 || fs.length > 12) continue; const o = [...fs].sort(); for (let i = 0; i < o.length; i++) for (let j = i + 1; j < o.length; j++) { const k = `${o[i]}\n${o[j]}`; pares.set(k, (pares.get(k) ?? 0) + 1); } }
  // mudam juntos: pelo menos 3 vezes, e em pelo menos 40% dos commits em que UM OU OUTRO mudou (um arquivo que muda em
  // quase todo commit, como um registro de andamento, não fica "junto" de tudo)
  const juntos = [...pares].map(([k, v]) => { const [a, b] = k.split("\n"); return { a, b, vezes: v, forca: v / (vezes.get(a)! + vezes.get(b)! - v) }; }).filter((p) => p.vezes >= 3 && p.forca >= 0.4).sort((x, y) => y.vezes - x.vezes || y.forca - x.forca || x.a.localeCompare(y.a)).slice(0, 8).map(({ a, b, vezes: v }) => ({ a, b, vezes: v }));
  let recente: MemoriaDoProjeto["recente"] = null;
  if (dias.length) { const fim = new Date(`${dias.at(-1)}T00:00:00Z`), desde = new Date(fim.getTime() - 14 * 864e5).toISOString().slice(0, 10), rs = commits.filter((c) => c.dia >= desde); if (rs.length && rs.length < commits.length) recente = { desde, escopos: conta(rs.map((c) => CONV.exec(c.assunto)?.[2] ?? "")).slice(0, 5), pastas: conta(rs.flatMap((c) => [...new Set(tocados(c).map(pastaDe))])).slice(0, 5) }; }
  const texto = commits.map((c) => c.assunto.replace(CONV, (t) => t.slice(t.indexOf(":") + 1))).join(" ").toLowerCase(), pt = (texto.match(/\b(de|para|com|não|uma?|na|no|que|corrige|adiciona|remove)\b|[ãõçáéíóú]/g) ?? []).length, en = (texto.match(/\b(the|for|with|add|adds|fix|fixes|remove|update|when|from|and)\b/g) ?? []).length;
  return { commits: commits.length, periodo: dias.length ? [dias[0], dias.at(-1)!] : null, autores: new Set(commits.map((c) => c.autor).filter(Boolean)).size, convencionais: conv.length, tipos: conta(conv.map((m) => m[1])).slice(0, 8), escopos: conta(conv.map((m) => m[2] ?? "")).slice(0, 10), pastas: conta(commits.flatMap((c) => [...new Set(tocados(c).map(pastaDe))])).slice(0, 10), arquivos: [...vezes].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 10), juntos, recente, idioma: pt + en < 8 ? null : pt >= en ? "pt" : "en" };
}

const md = (s: string) => s.replace(/[\u0000-\u001f]+/g, " ").replace(/([\\`*_[\]<>|#])/g, "\\$1"), cod = (s: string) => `\`${s.replace(/[\u0000-\u001f`]+/g, " ")}\``;
const lista = (v: [string, number][], f: (s: string) => string = md) => v.map(([n, q]) => `${f(n)} (${q})`).join(", ");
export function memoriaEmTexto(m: MemoriaDoProjeto, o: { agora?: Date } = {}): string {
  if (!m.commits) return "";
  const s = ["## Memória do projeto (tirada do histórico do git)", "", `Gerada em ${(o.agora ?? new Date()).toISOString().slice(0, 10)} a partir de ${m.commits} ${m.commits === 1 ? "commit" : "commits"}${m.periodo ? `, de ${m.periodo[0]} a ${m.periodo[1]}` : ""}${m.autores ? `, de ${m.autores} ${m.autores === 1 ? "pessoa" : "pessoas"}` : ""}. É estatística do histórico: mostra onde se mexe, não por quê.`, ""];
  const pc = m.convencionais / m.commits;
  s.push("### Como os commits são escritos", "");
  if (pc >= 0.6) s.push(`- Siga o formato \`tipo(escopo): assunto\`; ${Math.round(pc * 100)}% dos commits usam.`, `- Tipos em uso: ${lista(m.tipos, cod)}.`); else if (m.convencionais) s.push(`- Só ${Math.round(pc * 100)}% dos commits usam \`tipo(escopo): assunto\`; não há um formato firme.`); else s.push("- Os commits não seguem um formato fixo de prefixo.");
  if (m.idioma) s.push(`- As mensagens são escritas em ${m.idioma === "pt" ? "português" : "inglês"}.`);
  if (m.escopos.length) s.push(`- Escopos mais usados: ${lista(m.escopos, cod)}.`);
  if (m.pastas.length) s.push("", "### Onde o trabalho se concentra", "", ...m.pastas.map(([p, q]) => `- ${cod(p)}: ${q} ${q === 1 ? "commit" : "commits"}`));
  if (m.arquivos.length) s.push("", "### Arquivos que mais mudam", "", "Leia com cuidado antes de editar; costumam concentrar regras.", "", ...m.arquivos.map(([p, q]) => `- ${cod(p)}: ${q} ${q === 1 ? "vez" : "vezes"}`));
  if (m.juntos.length) s.push("", "### Arquivos que mudam juntos", "", "Ao mexer em um, confira o outro.", "", ...m.juntos.map((p) => `- ${cod(p.a)} e ${cod(p.b)}: ${p.vezes} vezes`));
  if (m.recente && (m.recente.escopos.length || m.recente.pastas.length)) s.push("", `### Em foco desde ${m.recente.desde}`, "", ...(m.recente.escopos.length ? [`- Escopos: ${lista(m.recente.escopos, cod)}.`] : []), ...(m.recente.pastas.length ? [`- Pastas: ${lista(m.recente.pastas, cod)}.`] : []));
  return s.join("\n") + "\n";
}
