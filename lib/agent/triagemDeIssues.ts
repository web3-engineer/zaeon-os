/**
 * TRIAGEM DE ISSUES (PURO): lê uma lista de issues (o JSON de `gh issue list --json number,title,body,labels` ou uma por
 * linha, "#12 título") e devolve, para cada uma, o tipo, a prioridade, o que falta para alguém conseguir agir e as
 * prováveis duplicadas, agrupadas pela semelhança do texto. É leitura de palavras, dita como tal: não confere a issue
 * contra o código, não responde a ninguém e não muda nada no repositório.
 */
export const COMANDO = "gh issue list --state open --limit 200 --json number,title,body,labels";
export const MAX_ENTRADA = 2_000_000, MAX_ISSUES = 500;
export type Tipo = "defeito" | "pedido" | "pergunta" | "documentacao" | "outro";
export const NOME_TIPO: Record<Tipo, string> = { defeito: "Defeito", pedido: "Pedido de função", pergunta: "Pergunta", documentacao: "Documentação", outro: "Outro" };
export type Prioridade = "alta" | "media" | "baixa";
export const NOME_PRIORIDADE: Record<Prioridade, string> = { alta: "Alta", media: "Média", baixa: "Baixa" };
export type Issue = { numero: number; titulo: string; corpo: string; etiquetas: string[] };
export type Triada = Issue & { tipo: Tipo; prioridade: Prioridade; porque: string; falta: string[]; duplicadaDe?: number };
export type Triagem = { issues: Triada[]; grupos: { principal: number; duplicadas: number[] }[]; contagem: Record<Tipo, number>; cortado: boolean };

const txt = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b-\u001f]/g, " ").slice(0, max) : "");
export function lerIssues(texto: string): { issues: Issue[]; cortado: boolean } {
  const bruto = String(texto ?? ""), t = bruto.slice(0, MAX_ENTRADA).trim(); let issues: Issue[] = [];
  if (t.startsWith("[")) { try { const j: unknown = JSON.parse(t); if (Array.isArray(j)) issues = j.filter((x): x is Record<string, unknown> => !!x && typeof x === "object").map((x, i) => ({ numero: Number.isInteger(x.number) && (x.number as number) > 0 ? (x.number as number) : i + 1, titulo: txt(x.title, 300).replace(/\s+/g, " ").trim(), corpo: txt(x.body, 20_000), etiquetas: (Array.isArray(x.labels) ? x.labels : []).map((l) => (typeof l === "string" ? l : txt((l as { name?: unknown })?.name, 60))).filter(Boolean).slice(0, 20) })).filter((x) => x.titulo); } catch { /* não é JSON válido: tenta por linha */ } }
  if (!issues.length) { let n = 0; issues = t.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).flatMap((l) => { const m = /^#?(\d{1,7})[\s:.)\-–—]+(.+)$/.exec(l); n++; const titulo = (m ? m[2] : l.replace(/^[-*+•]\s+/, "")).replace(/\s+/g, " ").trim().slice(0, 300); return titulo.length >= 4 && !/^[[\]{},]+$/.test(titulo) ? [{ numero: m ? Number(m[1]) : n, titulo, corpo: "", etiquetas: [] }] : []; }); }
  const vistos = new Set<number>(), unicas = issues.filter((x) => !vistos.has(x.numero) && vistos.add(x.numero));
  return { issues: unicas.slice(0, MAX_ISSUES), cortado: bruto.length > MAX_ENTRADA || unicas.length > MAX_ISSUES };
}

const VAZIAS = new Set("a o as os um uma de do da dos das em no na nos nas e ou que com por para ao aos se nao não the an of in on at to for and or is are be when with not it this that from by as".split(" "));
const palavras = (s: string) => new Set(s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((p) => p.length > 2 && !VAZIAS.has(p)).map((p) => p.slice(0, 5))); // o começo da palavra basta para juntar "crasha" e "crash", "salvar" e "salvou"
export const semelhanca = (a: string, b: string): number => { const x = palavras(a), y = palavras(b); if (!x.size || !y.size) return 0; let c = 0; for (const p of x) if (y.has(p)) c++; return c / (x.size + y.size - c); };

const RE = {
  defeito: /\b(bug|erro|error|falha|fail(s|ed|ure)?|crash\w*|quebra|quebrou|trava|travou|não funciona|nao funciona|doesn'?t work|not working|broken|exception|regress[aã]o|regression|500|404|tela branca|undefined is not)\b/i,
  pedido: /\b(feature|pedido|sugest[aã]o|suggest|request|seria bom|gostaria|would be nice|adicionar|add support|suporte a|permitir|allow|enhancement|melhoria)\b/i,
  pergunta: /\?\s*$|\b(como (eu )?(fa[cç]o|posso|uso)|how (do|can|to)|d[uú]vida|question|é poss[ií]vel|is it possible)\b/i,
  docs: /\b(docs?|documenta[cç][aã]o|documentation|readme|typo|erro de digita[cç][aã]o|tutorial|guia)\b/i,
  grave: /\b(perda de dados|data loss|perd(e|eu|i) (os |meus )?dados|seguran[cç]a|security|vulnerab\w+|vaza\w*|leak\w*|cve-\d+|crash\w*|n[aã]o (abre|inicia|carrega)|won'?t (start|load)|produ[cç][aã]o|production|todos os usu[aá]rios|all users|pagamento|payment|login (quebrado|não funciona)|cannot log ?in)\b/i,
  leve: /\b(typo|erro de digita[cç][aã]o|cosm[eé]tic\w+|alinhamento|espa[cç]amento|cor do|nice to have|minor|pequeno ajuste)\b/i,
  passos: /\b(passos|steps|reproduz\w+|reproduc\w+|como reproduzir|para reproduzir|1[.)]\s)/i,
  versao: /\b(vers[aã]o|version|v?\d+\.\d+(\.\d+)?|navegador|browser|chrome|firefox|safari|ios|android|windows|macos|linux)\b/i,
  esperado: /\b(esperad\w+|expected|deveria|should)\b/i,
};
function classificar(i: Issue): Pick<Triada, "tipo" | "prioridade" | "porque" | "falta"> {
  const tudo = `${i.titulo}\n${i.corpo}`, et = i.etiquetas.join(" ").toLowerCase();
  const tipo: Tipo = /bug|defeito/.test(et) || (RE.defeito.test(tudo) && !/enhancement|feature/.test(et)) ? "defeito" : /doc/.test(et) || RE.docs.test(i.titulo) ? "documentacao" : /enhancement|feature|pedido/.test(et) || RE.pedido.test(tudo) ? "pedido" : /question|d[uú]vida/.test(et) || RE.pergunta.test(i.titulo) ? "pergunta" : "outro";
  const grave = RE.grave.exec(tudo), leve = RE.leve.test(tudo);
  const prioridade: Prioridade = grave && tipo !== "pedido" && tipo !== "pergunta" ? "alta" : leve || tipo === "pergunta" || tipo === "documentacao" ? "baixa" : "media";
  const porque = prioridade === "alta" ? `Fala em "${grave![0].toLowerCase()}".` : prioridade === "baixa" ? (leve ? "Parece ajuste pequeno." : `${NOME_TIPO[tipo]} não bloqueia ninguém.`) : tipo === "defeito" ? "Defeito sem sinal de gravidade no texto." : "Sem sinal de urgência no texto.";
  const falta: string[] = [];
  if (!i.corpo.trim() && tipo !== "outro") falta.push("Não tem descrição, só o título.");
  else if (tipo === "defeito") { if (!RE.passos.test(i.corpo)) falta.push("Faltam os passos para reproduzir."); if (!RE.esperado.test(i.corpo)) falta.push("Falta dizer o que era esperado."); if (!RE.versao.test(i.corpo)) falta.push("Falta a versão ou o ambiente (navegador, sistema)."); }
  else if (tipo === "pedido" && i.corpo.trim().length < 80) falta.push("O pedido é curto: falta dizer o problema que ele resolve.");
  return { tipo, prioridade, porque, falta };
}

export function triar(texto: string, o: { limiar?: number } = {}): Triagem {
  const { issues, cortado } = lerIssues(texto), limiar = o.limiar ?? 0.55, ord = [...issues].sort((a, b) => a.numero - b.numero), dupDe = new Map<number, number>();
  // a mais antiga é a principal; compara título com título, e junta o corpo quando os dois têm
  for (let i = 0; i < ord.length; i++) { if (dupDe.has(ord[i].numero)) continue; for (let j = i + 1; j < ord.length; j++) { if (dupDe.has(ord[j].numero)) continue; const s = Math.max(semelhanca(ord[i].titulo, ord[j].titulo), ord[i].corpo && ord[j].corpo ? semelhanca(`${ord[i].titulo} ${ord[i].corpo.slice(0, 600)}`, `${ord[j].titulo} ${ord[j].corpo.slice(0, 600)}`) : 0); if (s >= limiar) dupDe.set(ord[j].numero, ord[i].numero); } }
  const peso = { alta: 0, media: 1, baixa: 2 }, contagem = { defeito: 0, pedido: 0, pergunta: 0, documentacao: 0, outro: 0 } as Record<Tipo, number>;
  const triadas = issues.map((i): Triada => { const c = classificar(i); contagem[c.tipo]++; const d = dupDe.get(i.numero); return { ...i, ...c, ...(d ? { duplicadaDe: d } : {}) }; }).sort((a, b) => peso[a.prioridade] - peso[b.prioridade] || a.numero - b.numero);
  const g = new Map<number, number[]>(); for (const [d, p] of dupDe) g.set(p, [...(g.get(p) ?? []), d]);
  return { issues: triadas, grupos: [...g].map(([principal, duplicadas]) => ({ principal, duplicadas: duplicadas.sort((a, b) => a - b) })).sort((a, b) => a.principal - b.principal), contagem, cortado };
}

const md = (s: string) => s.replace(/[\u0000-\u001f]+/g, " ").replace(/([\\`*_[\]<>|#])/g, "\\$1");
export function triagemEmMarkdown(t: Triagem, o: { agora?: Date } = {}): string {
  if (!t.issues.length) return "";
  const s = ["# Triagem de issues", "", `Feita em ${(o.agora ?? new Date()).toISOString().slice(0, 10)}, na Zaeon, sobre ${t.issues.length} ${t.issues.length === 1 ? "issue" : "issues"}. É leitura das palavras de cada issue: não foi conferida contra o código.`, ""];
  if (t.grupos.length) { s.push("## Prováveis duplicadas", ""); for (const g of t.grupos) s.push(`- \\#${g.principal} recebe ${g.duplicadas.map((d) => `\\#${d}`).join(", ")}`); s.push(""); }
  for (const p of ["alta", "media", "baixa"] as Prioridade[]) { const is = t.issues.filter((i) => i.prioridade === p && !i.duplicadaDe); if (!is.length) continue; s.push(`## Prioridade ${NOME_PRIORIDADE[p].toLowerCase()}`, "");
    for (const i of is) { s.push(`- **\\#${i.numero}** ${md(i.titulo)} (${NOME_TIPO[i.tipo]}). ${i.porque}`); for (const f of i.falta) s.push(`  - ${f}`); } s.push(""); }
  return s.join("\n");
}
