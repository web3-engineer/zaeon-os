/**
 * A MEMÓRIA COMO WIKI (PURO): o mesmo grafo da tela Memória vira um conjunto de páginas em Markdown ligadas entre si:
 * um índice, uma página por assunto e uma página por obra. Na página do assunto cada memória aponta para as obras em
 * que se apoia; na página da obra aparecem as memórias que se apoiam nela; "Ver também" liga assuntos que dividem obra
 * ou têm memórias vizinhas. Os links são relativos, então a pasta abre em qualquer leitor de Markdown.
 * É cópia para leitura: nada aqui muda a memória. A organização vem do grafo (por conta), não de um agente escrevendo.
 */
import { NOME_ORIGEM, ROTULO_SUSTENTO, type GrafoDaMemoria, type Neuronio } from "./grafo";

export type PaginaDaWiki = { caminho: string; texto: string };
const linha = (v: unknown, max = 2000): string => String(v ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max).replace(/([\\`*_[\]<>|#])/g, "\\$1");
const dia = (iso?: string): string => { const d = iso ? new Date(iso) : null; return d && !Number.isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : ""; };
const NOME_ESTADO = { conferida: "conferida na obra", citada: "citada, sem conferência", contestada: "contestada" } as const;
/** nome de arquivo seguro: só letras sem acento, algarismos e hífen; nunca vazio, nunca repetido */
export function fazerNomes(): (titulo: string) => string {
  const usados = new Set<string>();
  return (titulo) => { const base = String(titulo ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "pagina"; let nome = base, k = 2; while (usados.has(nome)) nome = `${base}-${k++}`; usados.add(nome); return nome; };
}
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export function memoriaEmWiki(grafo: GrafoDaMemoria, o: { agora?: Date } = {}): PaginaDaWiki[] {
  const nomeDoLobo = new Map(grafo.lobos.map((l) => [l.id, l.nome])), assuntoDe = (n: Neuronio) => nomeDoLobo.get(n.assunto)?.trim() || n.assunto?.trim() || "Sem assunto";
  const porAssunto = new Map<string, Neuronio[]>(); for (const n of grafo.neuronios) porAssunto.set(assuntoDe(n), [...(porAssunto.get(assuntoDe(n)) ?? []), n]);
  const assuntos = [...porAssunto.keys()].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const nomeA = fazerNomes(), nomeO = fazerNomes(), arqA = new Map(assuntos.map((a) => [a, nomeA(a)])), arqO = new Map(grafo.livros.map((l) => [l.id, nomeO(l.titulo)]));
  const porId = new Map(grafo.neuronios.map((n) => [n.id, n])), livro = new Map(grafo.livros.map((l) => [l.id, l]));
  const apoios = grafo.sinapses.filter((x): x is Extract<typeof x, { tipo: "apoio" }> => x.tipo === "apoio" && porId.has(x.de));
  // assuntos ligados: dividem uma obra, ou têm memórias vizinhas
  const ligados = new Map<string, Map<string, string>>();
  const liga = (a: string, b: string, porque: string) => { if (a === b) return; for (const [x, y] of [[a, b], [b, a]]) { const m = ligados.get(x) ?? new Map<string, string>(); if (!m.has(y)) m.set(y, porque); ligados.set(x, m); } };
  const assuntosDaObra = new Map<string, Set<string>>(); for (const x of apoios) assuntosDaObra.set(x.para, (assuntosDaObra.get(x.para) ?? new Set()).add(assuntoDe(porId.get(x.de)!)));
  for (const [idObra, as] of assuntosDaObra) { const l = livro.get(idObra); if (!l) continue; const v = [...as]; for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) liga(v[i], v[j], `apoiam-se na mesma obra: ${linha(l.titulo, 120)}`); }
  for (const x of grafo.sinapses) if (x.tipo === "vizinhas" && porId.has(x.de) && porId.has(x.para)) liga(assuntoDe(porId.get(x.de)!), assuntoDe(porId.get(x.para)!), "têm memórias parecidas");
  const hoje = dia((o.agora ?? new Date()).toISOString()), total = grafo.neuronios.length, c = grafo.contagem, paginas: PaginaDaWiki[] = [];
  // índice
  const s = ["# Memória na Zaeon", "", `Wiki gerada em ${hoje}. ${plural(total, "memória", "memórias")} em ${plural(assuntos.length, "assunto", "assuntos")}, apoiadas em ${plural(grafo.livros.length, "obra", "obras")}: ${c.conferida} conferidas na obra, ${c.citada} que citam uma obra sem conferência, ${c.contestada} contestadas e ${c.solta} sem obra.`, "", "Estas páginas são uma cópia para leitura. Mudar o texto aqui não muda o que os agentes guardam; para corrigir ou esquecer uma memória, use a tela Memória.", ""];
  if (!total) s.push("Ainda não há nenhuma memória guardada.", "");
  if (assuntos.length) { s.push("## Assuntos", ""); for (const a of assuntos) { const ns = porAssunto.get(a)!; s.push(`- [${linha(a, 200)}](assuntos/${arqA.get(a)}.md): ${plural(ns.length, "memória", "memórias")}, ${ns.filter((n) => n.sustento === "conferida").length} conferidas`); } s.push(""); }
  if (grafo.livros.length) { s.push("## Obras", ""); for (const l of [...grafo.livros].sort((x, y) => x.titulo.localeCompare(y.titulo, "pt-BR"))) s.push(`- [${linha(l.titulo, 300)}](obras/${arqO.get(l.id)}.md)${l.autoria ? `, ${linha(l.autoria, 200)}` : ""}: ${plural(apoios.filter((x) => x.para === l.id).length, "memória se apoia nela", "memórias se apoiam nela")}`); s.push(""); }
  paginas.push({ caminho: "index.md", texto: s.join("\n") });
  // uma página por assunto
  for (const a of assuntos) {
    const ns = porAssunto.get(a)!, p = [`# ${linha(a, 200)}`, "", `[Voltar ao índice](../index.md). ${plural(ns.length, "memória", "memórias")} neste assunto.`, ""];
    for (const n of ns) {
      p.push(`- ${linha(n.texto)}`, `  - ${[NOME_ORIGEM[n.origem], dia(n.em), ROTULO_SUSTENTO[n.sustento], n.aposentado ? "substituída por outra mais nova" : ""].filter(Boolean).join("; ")}`);
      for (const x of apoios) {
        if (x.de !== n.id) continue; const l = livro.get(x.para);
        const onde = x.localizador ? [x.localizador.secao ? linha(x.localizador.secao, 120) : "", x.localizador.pagina ? `p. ${x.localizador.pagina}` : "", x.localizador.paragrafo ? `parágrafo ${x.localizador.paragrafo}` : ""].filter(Boolean).join(", ") : "";
        p.push(`  - Obra: ${l ? `[${linha(l.titulo, 300)}](../obras/${arqO.get(l.id)}.md)` : "obra que não está mais na estante"} (${NOME_ESTADO[x.estado]}${onde ? `; ${onde}` : ""})`);
        if (x.trecho?.trim()) p.push(`    - Trecho: “${linha(x.trecho, 1200)}”`);
      }
    }
    const viz = [...(ligados.get(a) ?? [])].sort((x, y) => x[0].localeCompare(y[0], "pt-BR"));
    if (viz.length) { p.push("", "## Ver também", ""); for (const [b, porque] of viz) p.push(`- [${linha(b, 200)}](${arqA.get(b)}.md): ${porque}`); }
    paginas.push({ caminho: `assuntos/${arqA.get(a)}.md`, texto: p.join("\n") + "\n" });
  }
  // uma página por obra
  for (const l of grafo.livros) {
    const meus = apoios.filter((x) => x.para === l.id), p = [`# ${linha(l.titulo, 300)}`, "", `[Voltar ao índice](../index.md).${l.autoria ? ` ${linha(l.autoria, 200)}.` : ""} ${plural(meus.length, "memória se apoia nesta obra", "memórias se apoiam nesta obra")}.`, ""];
    for (const x of meus) { const n = porId.get(x.de)!, a = assuntoDe(n); p.push(`- ${linha(n.texto)}`, `  - ${NOME_ESTADO[x.estado]}; em [${linha(a, 200)}](../assuntos/${arqA.get(a)}.md)`); if (x.trecho?.trim()) p.push(`  - Trecho: “${linha(x.trecho, 1200)}”`); }
    paginas.push({ caminho: `obras/${arqO.get(l.id)}.md`, texto: p.join("\n") + "\n" });
  }
  return paginas;
}
export const nomeDaWiki = (agora: Date = new Date()): string => `memoria-zaeon-wiki-${dia(agora.toISOString())}.zip`;
