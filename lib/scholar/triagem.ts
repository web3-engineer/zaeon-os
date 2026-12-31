/**
 * TRIAGEM DOS ACHADOS (PURO): a pessoa diz os critérios de entrada e de saída, cada trabalho recebe uma decisão com o
 * motivo, a pessoa pode virar qualquer decisão à mão e só então aprova a lista. Nada aqui chama modelo.
 * A conta final (achados, tirados por motivo, incluídos) é o fluxo que uma revisão sistemática mostra.
 */
import { retratada, sinaisDoVeiculo } from "./rigor";
import type { Paper } from "./types";

export type Criterios = {
  anoDe?: number; anoAte?: number;
  soAcessoAberto?: boolean; semPreprint?: boolean; semRetratadas?: boolean;
  minCitacoes?: number;
  /** pelo menos uma destas palavras no título ou no resumo */
  comPalavras?: string[];
  /** nenhuma destas palavras no título ou no resumo */
  semPalavras?: string[];
};
export const CRITERIOS_PADRAO: Criterios = { semRetratadas: true };

export type Motivo = "retratada" | "antes_do_periodo" | "depois_do_periodo" | "sem_ano" | "acesso_fechado" | "preprint" | "poucas_citacoes" | "citacoes_nao_informadas" | "sem_as_palavras" | "tem_palavra_vetada";
export const NOME_MOTIVO: Record<Motivo, string> = {
  retratada: "Retratada pela revista", antes_do_periodo: "Anterior ao período", depois_do_periodo: "Posterior ao período", sem_ano: "Sem ano informado",
  acesso_fechado: "Acesso fechado", preprint: "Preprint, sem revisão por pares", poucas_citacoes: "Menos citações que o mínimo", citacoes_nao_informadas: "Citações não informadas",
  sem_as_palavras: "Não traz nenhuma das palavras pedidas", tem_palavra_vetada: "Traz uma palavra vetada",
};
export type Decisao = { id: string; incluir: boolean; motivos: Motivo[]; aMao: boolean };

const semAcento = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
export const palavrasDe = (t: string): string[] => [...new Set(t.split(/[,;\n]+/).map((p) => semAcento(p).trim()).filter((p) => p.length > 1))].slice(0, 20);

export function motivosDe(p: Paper, c: Criterios): Motivo[] {
  const m: Motivo[] = [];
  if (c.semRetratadas && retratada(p)) m.push("retratada");
  if (c.anoDe != null || c.anoAte != null) {
    if (p.year == null) m.push("sem_ano");
    else { if (c.anoDe != null && p.year < c.anoDe) m.push("antes_do_periodo"); if (c.anoAte != null && p.year > c.anoAte) m.push("depois_do_periodo"); }
  }
  if (c.soAcessoAberto && !p.openAccess) m.push("acesso_fechado");
  if (c.semPreprint && sinaisDoVeiculo(p).includes("preprint")) m.push("preprint");
  if (c.minCitacoes != null && c.minCitacoes > 0) { if (p.citationCount == null) m.push("citacoes_nao_informadas"); else if (p.citationCount < c.minCitacoes) m.push("poucas_citacoes"); }
  const texto = semAcento(`${p.title} ${p.abstract ?? ""}`);
  if (c.comPalavras?.length && !c.comPalavras.some((x) => texto.includes(semAcento(x)))) m.push("sem_as_palavras");
  if (c.semPalavras?.some((x) => texto.includes(semAcento(x)))) m.push("tem_palavra_vetada");
  return m;
}

/** a decisão de cada trabalho; `aMao` (id → incluir?) é a palavra final da pessoa sobre aquele trabalho */
export function triar(papers: Paper[], c: Criterios, aMao: Record<string, boolean> = {}): Decisao[] {
  return papers.map((p) => {
    const motivos = motivosDe(p, c), pelaRegra = !motivos.length;
    const virou = p.id in aMao && aMao[p.id] !== pelaRegra;
    return { id: p.id, incluir: virou ? aMao[p.id] : pelaRegra, motivos, aMao: virou };
  });
}

export type Fluxo = { achados: number; incluidos: number; excluidos: number; viradosAMao: number; porMotivo: { motivo: Motivo; quantos: number }[] };
/** a conta da triagem; um trabalho com dois motivos conta nos dois */
export function fluxoDaTriagem(ds: Decisao[]): Fluxo {
  const por = new Map<Motivo, number>();
  for (const d of ds) if (!d.incluir) for (const m of d.motivos) por.set(m, (por.get(m) ?? 0) + 1);
  return { achados: ds.length, incluidos: ds.filter((d) => d.incluir).length, excluidos: ds.filter((d) => !d.incluir).length, viradosAMao: ds.filter((d) => d.aMao).length, porMotivo: [...por.entries()].map(([motivo, quantos]) => ({ motivo, quantos })).sort((a, b) => b.quantos - a.quantos) };
}

/** o que a pessoa aprovou, para baixar: critérios, conta e a decisão de cada trabalho */
export function registroDaTriagem(pergunta: string, papers: Paper[], c: Criterios, ds: Decisao[], aprovadaEm: string) {
  const por = new Map(papers.map((p) => [p.id, p]));
  return { versao: 1 as const, pergunta: pergunta.trim(), aprovadaEm, criterios: c, fluxo: fluxoDaTriagem(ds), trabalhos: ds.map((d) => { const p = por.get(d.id); return { id: d.id, titulo: p?.title ?? "", ano: p?.year, doi: p?.doi, decisao: d.incluir ? "incluido" : "excluido", motivos: d.motivos.map((m) => NOME_MOTIVO[m]), decididoAMao: d.aMao }; }) };
}
