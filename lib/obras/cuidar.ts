/**
 * A MEMÓRIA EM CAMADAS (PURO), tirada do grafo que a tela já tem, sem chamar modelo:
 *   • por dia: o que entrou na memória em cada dia, do mais recente para trás;
 *   • o centro: as memórias que mais pesam em cada assunto (peso, conferência na obra, vizinhas);
 *   • o que sei sobre você: o que a pessoa disse de si nas conversas, separado por tipo, para ela corrigir;
 *   • refletir sobre um assunto: o que dá para juntar, o que está em conflito e o que não tem obra por trás;
 *   • relações com tipo: apoia, corrige, contradiz.
 */
import { deveGuardar, type Tipo } from "@/lib/agent/memory-regra";
import { oposicao } from "@/lib/scholar/rigor-indice";
import type { GrafoDaMemoria, Neuronio } from "./grafo";
import { palavrasDe, parecenca } from "./saude";

const vivos = (g: GrafoDaMemoria) => g.neuronios.filter((n) => !n.aposentado);
const nomeDoAssunto = (g: GrafoDaMemoria, id: string) => g.lobos.find((l) => l.id === id)?.nome ?? id;

export type Dia = { dia: string; memorias: string[]; assuntos: string[]; conferidas: number };
/** o que entrou em cada dia (data no fuso de Brasília), do mais recente para trás; memória sem data fica de fora */
export function camadaDiaria(g: GrafoDaMemoria, max = 30): Dia[] {
  const por = new Map<string, Neuronio[]>();
  for (const n of vivos(g)) {
    const t = n.em ? Date.parse(n.em) : NaN;
    if (Number.isNaN(t)) continue;
    const dia = new Date(t - 3 * 3_600_000).toISOString().slice(0, 10);
    por.set(dia, [...(por.get(dia) ?? []), n]);
  }
  return [...por.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, max).map(([dia, ns]) => ({
    dia, memorias: ns.map((n) => n.id), assuntos: [...new Set(ns.map((n) => nomeDoAssunto(g, n.assunto)))], conferidas: ns.filter((n) => n.sustento === "conferida").length,
  }));
}

export type Centro = { assunto: string; nome: string; memorias: { id: string; texto: string; nota: number }[] };
/** as memórias que mais pesam em cada assunto: peso, mais a conferência na obra, mais quantas vizinhas tem; contestada não entra */
export function resumoCentral(g: GrafoDaMemoria, porAssunto = 3, maxAssuntos = 8): Centro[] {
  const vizinhas = new Map<string, number>();
  for (const s of g.sinapses) if (s.tipo === "vizinhas") { vizinhas.set(s.de, (vizinhas.get(s.de) ?? 0) + 1); vizinhas.set(s.para, (vizinhas.get(s.para) ?? 0) + 1); }
  const por = new Map<string, { id: string; texto: string; nota: number }[]>();
  for (const n of vivos(g)) {
    if (n.sustento === "contestada") continue;
    const nota = Math.round((n.peso + (n.sustento === "conferida" ? 0.4 : n.sustento === "citada" ? 0.15 : 0) + Math.min(0.3, (vizinhas.get(n.id) ?? 0) * 0.1)) * 100) / 100;
    por.set(n.assunto, [...(por.get(n.assunto) ?? []), { id: n.id, texto: n.texto, nota }]);
  }
  return [...por.entries()].map(([assunto, ms]) => ({ assunto, nome: nomeDoAssunto(g, assunto), memorias: ms.sort((a, b) => b.nota - a.nota).slice(0, porAssunto) }))
    .sort((a, b) => (b.memorias[0]?.nota ?? 0) - (a.memorias[0]?.nota ?? 0)).slice(0, maxAssuntos);
}

export type SobreVoce = { tipo: Tipo; memorias: { id: string; texto: string }[] }[];
/** a mesma coisa quando a memória foi guardada na terceira pessoa ("Você pediu…", "Você quer…") */
const EM_TERCEIRA: [Tipo, RegExp][] = [
  ["preferencia", /^voce (prefere|pediu|gosta|nao gosta|quer que)\b/],
  ["objetivo", /^voce (quer|pretende|precisa|esta se preparando|vai prestar)\b/],
  ["identidade", /^voce (e|trabalha|estuda|mora|faz|esta aprendendo|tem \d+ anos)\b/],
  ["decisao", /^voce (decidiu|combinou|escolheu)\b/],
  ["correcao", /^voce corrigiu\b/],
];
export function tipoDaMemoria(texto: string): Tipo | null {
  const direto = deveGuardar(texto);
  if (direto) return direto.tipo;
  const t = texto.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
  return EM_TERCEIRA.find(([, re]) => re.test(t))?.[0] ?? null;
}
const ORDEM: Tipo[] = ["identidade", "preferencia", "objetivo", "decisao", "correcao"];
/** o que a pessoa disse de si nas conversas, por tipo; a mais recente primeiro */
export function oQueSeiSobreVoce(g: GrafoDaMemoria, porTipo = 8): SobreVoce {
  const por = new Map<Tipo, Neuronio[]>();
  for (const n of vivos(g)) { if (n.origem !== "conversa") continue; const tipo = tipoDaMemoria(n.texto); if (tipo) por.set(tipo, [...(por.get(tipo) ?? []), n]); }
  return ORDEM.filter((t) => por.has(t)).map((tipo) => ({ tipo, memorias: por.get(tipo)!.sort((a, b) => (b.em ?? "").localeCompare(a.em ?? "")).slice(0, porTipo).map((n) => ({ id: n.id, texto: n.texto })) }));
}

export type Reflexao = {
  /** as memórias que falam do assunto */
  sobre: string[];
  /** grupos que dizem quase o mesmo: dá para juntar */
  juntar: string[][];
  conflitos: { a: string; b: string; motivo: "negacao" | "sentido_oposto" }[];
  semObra: string[];
};
export const MAX_REFLEXAO = 120;
/** relê as memórias de um assunto (todas as palavras do pedido têm de aparecer) e aponta o que juntar e o que se opõe */
export function refletir(g: GrafoDaMemoria, assunto: string): Reflexao {
  const q = [...palavrasDe(assunto)];
  const sobre = !q.length ? [] : vivos(g).map((n) => ({ n, p: palavrasDe(`${n.texto} ${nomeDoAssunto(g, n.assunto)}`) })).filter((x) => q.every((w) => [...x.p].some((y) => y.startsWith(w)))).slice(0, MAX_REFLEXAO);
  const juntar: string[][] = [], usado = new Set<string>(), conflitos: Reflexao["conflitos"] = [];
  for (let i = 0; i < sobre.length; i++) {
    const grupo = [sobre[i].n.id];
    for (let j = i + 1; j < sobre.length; j++) {
      const m = oposicao(sobre[i].n.texto, sobre[j].n.texto);
      if (m) { conflitos.push({ a: sobre[i].n.id, b: sobre[j].n.id, motivo: m }); continue; }
      if (!usado.has(sobre[i].n.id) && !usado.has(sobre[j].n.id) && parecenca(palavrasDe(sobre[i].n.texto), palavrasDe(sobre[j].n.texto)) >= 0.5) grupo.push(sobre[j].n.id);
    }
    if (grupo.length > 1) { juntar.push(grupo); for (const id of grupo) usado.add(id); }
  }
  return { sobre: sobre.map((x) => x.n.id), juntar, conflitos, semObra: sobre.filter((x) => x.n.sustento === "solta").map((x) => x.n.id) };
}

export type Relacao = { de: string; para: string; tipo: "apoia" | "corrige" | "contradiz" | "nao_sustenta" };
/** as relações do grafo com nome: a obra apoia (ou não sustenta) a memória, uma memória corrige outra, duas vizinhas se contradizem */
export function relacoesComTipo(g: GrafoDaMemoria): Relacao[] {
  const texto = new Map(g.neuronios.map((n) => [n.id, n.texto]));
  const saida: Relacao[] = [];
  for (const s of g.sinapses) {
    if (s.tipo === "apoio") saida.push({ de: s.para, para: s.de, tipo: s.estado === "contestada" ? "nao_sustenta" : "apoia" });
    else if (s.tipo === "substitui") saida.push({ de: s.para, para: s.de, tipo: "corrige" });
    else if (s.tipo === "vizinhas" && oposicao(texto.get(s.de) ?? "", texto.get(s.para) ?? "")) saida.push({ de: s.de, para: s.para, tipo: "contradiz" });
  }
  return saida;
}
