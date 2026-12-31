/**
 * O RIGOR DE UMA PESQUISA, À MOSTRA (PURO): o que dá para dizer sobre a confiança de um resultado só com o que a
 * pesquisa já tem (as referências e as evidências), sem chamar ninguém.
 *   • independência: fontes que são a mesma origem (versões do mesmo trabalho, mesmo grupo de autores) contam como uma;
 *   • retratação: obra retirada pela revista é sinalizada e não sustenta nada;
 *   • sinais do veículo: preprint, sem veículo, sem DOI. NÃO é nota de periódico: aqui não há lista de periódicos
 *     predatórios nem fator de impacto, e a tela diz isso;
 *   • matriz de cobertura: cada afirmação × as fontes que a sustentam, e as fontes lidas que não sustentaram nada.
 */
import type { EvidenceRecord, Paper } from "./types";

const semAcento = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const tituloBase = (t: string) => semAcento(t).replace(/^\s*(retracted|withdrawn|retraction notice)\s*[:\-–]?\s*/i, "").replace(/[^a-z0-9]+/g, " ").trim();
const sobrenome = (a: string) => { const p = semAcento(a).replace(/[^a-z ,]/g, "").trim(); return (p.includes(",") ? p.split(",")[0] : p.split(" ").pop() ?? "").trim(); };

/** a obra foi retirada? (pelo título, que é como os catálogos marcam: "RETRACTED: …", "WITHDRAWN: …") */
export const retratada = (p: Pick<Paper, "title">): boolean => /^\s*(retracted|withdrawn|retraction notice|retratado|artigo retratado)\b/i.test(p.title);

export type SinalDoVeiculo = "preprint" | "sem_veiculo" | "sem_doi" | "retratada";
export const NOME_SINAL: Record<SinalDoVeiculo, string> = {
  preprint: "Preprint: ainda sem revisão por pares", sem_veiculo: "Sem revista ou editora informada", sem_doi: "Sem DOI", retratada: "Retratada pela revista",
};
const RE_PREPRINT = /\b(arxiv|biorxiv|medrxiv|chemrxiv|ssrn|preprints?\.org|research square|osf preprints|psyarxiv|zenodo)\b/i;
export function sinaisDoVeiculo(p: Paper): SinalDoVeiculo[] {
  const s: SinalDoVeiculo[] = [];
  if (retratada(p)) s.push("retratada");
  const preprint = RE_PREPRINT.test(p.venue ?? "") || (!p.venue && !!p.arxivId) || /^10\.(48550|1101|21203|2139)\//.test(p.doi ?? "");
  if (preprint) s.push("preprint");
  else if (!p.venue?.trim()) s.push("sem_veiculo");
  if (!p.doi && !p.arxivId) s.push("sem_doi");
  return s;
}

/**
 * Grupos de fontes que NÃO são independentes entre si: o mesmo trabalho em duas versões (título igual), ou o mesmo
 * grupo (primeiro autor igual e pelo menos metade dos autores em comum). Cada grupo conta como UMA fonte.
 */
export function gruposDependentes(papers: Paper[]): { ids: string[]; motivo: "mesmo_trabalho" | "mesmo_grupo" }[] {
  const pai = new Map<string, string>(), motivo = new Map<string, "mesmo_trabalho" | "mesmo_grupo">();
  const raiz = (x: string): string => { let r = x; while (pai.get(r) !== r) r = pai.get(r)!; return r; };
  for (const p of papers) pai.set(p.id, p.id);
  const dados = papers.map((p) => ({ p, t: tituloBase(p.title), a: new Set(p.authors.map(sobrenome).filter(Boolean)), primeiro: p.authors[0] ? sobrenome(p.authors[0]) : "" }));
  for (let i = 0; i < dados.length; i++) for (let j = i + 1; j < dados.length; j++) {
    const x = dados[i], y = dados[j];
    let m: "mesmo_trabalho" | "mesmo_grupo" | null = null;
    if (x.t.length > 12 && x.t === y.t) m = "mesmo_trabalho";
    else if (x.primeiro && x.primeiro === y.primeiro && x.a.size >= 2 && y.a.size >= 2) {
      let comum = 0; for (const n of x.a) if (y.a.has(n)) comum += 1;
      if (comum / Math.min(x.a.size, y.a.size) >= 0.5 && comum >= 2) m = "mesmo_grupo";
    }
    if (!m) continue;
    const rx = raiz(x.p.id), ry = raiz(y.p.id);
    if (rx !== ry) pai.set(ry, rx);
    const r = raiz(x.p.id);
    if (m === "mesmo_trabalho" || !motivo.has(r)) motivo.set(r, m);
  }
  const grupos = new Map<string, string[]>();
  for (const p of papers) { const r = raiz(p.id); grupos.set(r, [...(grupos.get(r) ?? []), p.id]); }
  return [...grupos.entries()].filter(([, ids]) => ids.length > 1).map(([r, ids]) => ({ ids, motivo: motivo.get(r) ?? "mesmo_grupo" }));
}

export type LinhaDeCobertura = {
  afirmacao: string;
  /** as fontes que sustentam, já sem as retratadas */
  fontes: string[];
  /** quantas origens independentes há por trás (um grupo dependente conta como uma) */
  independentes: number;
  conferida: boolean;
  /** a afirmação só tinha fonte retratada */
  semApoio: boolean;
};
export type Rigor = {
  fontes: number; independentes: number;
  grupos: { ids: string[]; motivo: "mesmo_trabalho" | "mesmo_grupo" }[];
  retratadas: string[];
  sinais: Record<string, SinalDoVeiculo[]>;
  cobertura: LinhaDeCobertura[];
  /** fontes que entraram na lista mas não sustentam nenhuma afirmação */
  semUso: string[];
  resumo: { afirmacoes: number; conferidas: number; deUmaFonteSo: number; semApoio: number };
};

export function rigorDaPesquisa(references: Paper[], evidence: EvidenceRecord[]): Rigor {
  const grupos = gruposDependentes(references);
  const origem = new Map<string, string>();
  for (const g of grupos) for (const id of g.ids) origem.set(id, g.ids[0]);
  const fora = new Set(references.filter(retratada).map((p) => p.id));
  const conhecidas = new Set(references.map((p) => p.id));
  const porAfirmacao = new Map<string, EvidenceRecord[]>();
  for (const e of evidence) { const k = e.claim.replace(/\s+/g, " ").trim(); if (k && conhecidas.has(e.paperId)) porAfirmacao.set(k, [...(porAfirmacao.get(k) ?? []), e]); }
  const cobertura: LinhaDeCobertura[] = [...porAfirmacao.entries()].map(([afirmacao, es]) => {
    const vivas = es.filter((e) => !fora.has(e.paperId));
    const fontes = [...new Set(vivas.map((e) => e.paperId))];
    return { afirmacao, fontes, independentes: new Set(fontes.map((f) => origem.get(f) ?? f)).size, conferida: vivas.some((e) => e.verified), semApoio: !fontes.length };
  });
  const usadas = new Set(evidence.map((e) => e.paperId));
  const vivas = references.filter((p) => !fora.has(p.id));
  return {
    fontes: references.length, independentes: new Set(vivas.map((p) => origem.get(p.id) ?? p.id)).size, grupos, retratadas: [...fora],
    sinais: Object.fromEntries(references.map((p) => [p.id, sinaisDoVeiculo(p)]).filter(([, s]) => (s as SinalDoVeiculo[]).length)),
    cobertura: cobertura.sort((a, b) => Number(b.semApoio) - Number(a.semApoio) || a.independentes - b.independentes),
    semUso: references.filter((p) => !usadas.has(p.id)).map((p) => p.id),
    resumo: { afirmacoes: cobertura.length, conferidas: cobertura.filter((c) => c.conferida).length, deUmaFonteSo: cobertura.filter((c) => c.independentes === 1).length, semApoio: cobertura.filter((c) => c.semApoio).length },
  };
}
