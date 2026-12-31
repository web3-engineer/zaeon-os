/**
 * lib/obras/apanhar.ts — de onde as ligações nascem. PURO: cada função recebe o que um canto da Zaeon já produz e
 * devolve "esta afirmação se apoia nesta obra, deste jeito". Quem grava é lib/obras/server.
 *
 * Os quatro cantos:
 *   chat      — evidências de uma resposta (o modelo apontou a fonte; ninguém conferiu)            → citada
 *   pesquisa  — busca acadêmica: o trecho foi comparado com o texto do artigo (lib/scholar/verify)   → conferida | citada
 *   conselho  — afirmações de um estudo verificadas pelo Conselho (EstudoAfirmacao)                 → conferida | contestada
 *   estudo    — referências numeradas [n] que uma lição citou                                         → citada
 *
 * A memória é identificada pelo TEXTO (chaveDaMemoria): a gaveta do L3 guarda o texto literal, então a mesma conta
 * feita aqui e na hora de montar o grafo cai no mesmo neurônio, sem precisar do id que o banco deu à gaveta.
 */
import type { StructuredAnswer } from "@/lib/agent/contracts";
import type { EvidenceRecord, Locator, Paper } from "@/lib/scholar/types";
import type { Fonte } from "@/lib/estudo/gerador/referencias";
import { obraDaFonteDaLicao, obraDaFonteDoChat, obraDaFonteDoConselho, obraDoArtigo } from "./chave";
import type { EstadoLigacao, Localizador, Obra, OrigemLigacao } from "./tipos";

export type Apoio = {
  obra: Obra;
  /** a afirmação, como vai para a memória */
  afirmacao: string;
  /** chaveDaMemoria(texto da gaveta) ou o id da afirmação/nó */
  alvo: { tipo: "gaveta" | "no" | "afirmacao"; id: string; escopo?: string };
  trecho?: string;
  localizador?: Localizador;
  estado: EstadoLigacao;
  origem: OrigemLigacao;
  escopo?: string;
};

/** Identidade de uma memória pelo texto (sem caixa, acento, pontuação nem espaço a mais): 16 hex. */
export function chaveDaMemoria(texto: string): string {
  const t = (texto ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  let a = 2166136261, b = 0x9e3779b9;
  for (let i = 0; i < t.length; i++) {
    const c = t.charCodeAt(i);
    a ^= c; a = Math.imul(a, 16777619);
    b ^= c + i; b = Math.imul(b, 0x85ebca6b); b ^= b >>> 13;
  }
  return (a >>> 0).toString(16).padStart(8, "0") + (b >>> 0).toString(16).padStart(8, "0");
}

/** O texto que lib/agent/memory-provider grava para uma evidência (tem de ser IGUAL para a chave bater). */
export const textoDaCitacao = (claim: string, titulo?: string): string => `${claim}${titulo ? ` — ${titulo}` : ""}`;

/** Chat: cada evidência com fonte vira um apoio "citada" (o modelo apontou; ninguém abriu a obra). */
export function apoiosDoChat(resposta: Pick<StructuredAnswer, "evidencia"> | null | undefined, escopo?: string | null): Apoio[] {
  const out: Apoio[] = [];
  for (const e of resposta?.evidencia ?? []) {
    const obra = obraDaFonteDoChat(e?.source);
    if (!obra || !e?.claim) continue;
    out.push({
      obra, afirmacao: e.claim, alvo: { tipo: "gaveta", id: chaveDaMemoria(textoDaCitacao(e.claim, e.source?.title)) },
      localizador: e.source?.page ? { pagina: e.source.page } : undefined, estado: "citada", origem: "chat", escopo: escopo ?? undefined,
    });
  }
  return out;
}

const localDe = (l?: Locator): Localizador | undefined =>
  !l ? undefined : l.kind === "pdf" ? { pagina: l.page, paragrafo: l.paragraph } : l.kind === "fulltext" ? { secao: l.section, paragrafo: l.paragraph } : { secao: "resumo" };

/**
 * Pesquisa: a evidência traz o trecho e se ele foi achado no texto do artigo. Achado = conferida. Não achado mas com
 * texto integral à mão = contestada (procuramos e não está lá). Sem texto integral = citada (não deu para conferir).
 */
export function apoiosDaPesquisa(artigos: Paper[], evidencias: EvidenceRecord[], escopo?: string | null): Apoio[] {
  const porId = new Map(artigos.map((p) => [p.id, p]));
  const out: Apoio[] = [];
  for (const e of evidencias ?? []) {
    const p = porId.get(e.paperId);
    const obra = p ? obraDoArtigo(p) : null;
    if (!obra || !e.claim) continue;
    const estado: EstadoLigacao = e.verified ? "conferida" : e.fullTextAvailable && e.quote ? "contestada" : "citada";
    out.push({
      obra, afirmacao: e.claim, alvo: { tipo: "gaveta", id: chaveDaMemoria(e.claim) }, trecho: e.quote || undefined,
      localizador: localDe(e.locator), estado, origem: "pesquisa", escopo: escopo ?? undefined,
    });
  }
  return out;
}

export type AfirmacaoDoConselho = {
  id: string; estudoId: string; noId: string; texto: string; veredito: string; base?: string | null;
  fontes?: { titulo?: unknown; url?: unknown; citacao?: unknown }[] | null;
};

/**
 * Conselho: "comprovado" pela FONTE com a citação = conferida; comprovado por conta/consenso/reuso com fonte anexada =
 * citada (a fonte acompanha, mas o voto não veio dela); "corrigido" = contestada (o que estava escrito não se sustentava).
 * "suposicao" e "em_revisao" não viram apoio: ficam memórias soltas, que é o que são.
 */
export function apoiosDoConselho(afirmacoes: AfirmacaoDoConselho[]): Apoio[] {
  const out: Apoio[] = [];
  for (const a of afirmacoes ?? []) {
    if (a.veredito !== "comprovado" && a.veredito !== "corrigido") continue;
    for (const f of a.fontes ?? []) {
      const obra = obraDaFonteDoConselho(f);
      if (!obra) continue;
      const citacao = typeof f.citacao === "string" ? f.citacao.trim() : "";
      const estado: EstadoLigacao = a.veredito === "corrigido" ? "contestada" : a.base === "fonte" && citacao ? "conferida" : "citada";
      out.push({
        obra, afirmacao: a.texto, alvo: { tipo: "afirmacao", id: a.id, escopo: a.estudoId }, trecho: citacao || undefined,
        estado, origem: "conselho", escopo: a.estudoId,
      });
    }
  }
  return out;
}

/** Os números entre colchetes que um texto cita: "[2]" e "[1, 4]" → {1,2,4}. */
export function numerosCitados(texto: string): Set<number> {
  const out = new Set<number>();
  for (const m of (texto ?? "").matchAll(/\[(\d{1,2}(?:\s*,\s*\d{1,2})*)\]/g)) for (const n of m[1].split(",")) out.add(Number(n.trim()));
  return out;
}

/**
 * Estudo: cada frase de uma lição que cita [n] se apoia na referência n. A frase é a afirmação; a ligação é "citada"
 * (a lição leu o resumo do artigo, não o texto inteiro). Até `max` por lição, para a lição não virar 200 neurônios.
 */
export function apoiosDaLicao(a: { estudoId: string; noId: string; texto: string; fontes: Fonte[]; max?: number }): Apoio[] {
  const porN = new Map(a.fontes.map((f) => [f.n, f]));
  const out: Apoio[] = [];
  const frases = (a.texto ?? "").replace(/\s+/g, " ").split(/(?<=[.!?])\s+(?=[A-ZÀ-Ú0-9"“(])/);
  for (const frase of frases) {
    const ns = numerosCitados(frase);
    if (!ns.size || frase.length < 30) continue;
    const afirmacao = frase.replace(/\s*\[\d{1,2}(?:\s*,\s*\d{1,2})*\]/g, "").trim();
    for (const n of ns) {
      const f = porN.get(n);
      const obra = f ? obraDaFonteDaLicao(f) : null;
      if (!obra) continue;
      out.push({ obra, afirmacao, alvo: { tipo: "no", id: `${a.noId}:${chaveDaMemoria(afirmacao)}`, escopo: a.estudoId }, estado: "citada", origem: "estudo", escopo: a.estudoId });
      if (out.length >= (a.max ?? 12)) return out;
    }
  }
  return out;
}
