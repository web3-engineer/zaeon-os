/** lib/estudo/verificar/tipos — o contrato do Conselho que verifica os estudos (PURO). Desenho: docs/superpowers/specs/2026-12-24-conselho-verifica-estudos-design.md */
import type { Prova } from "@/lib/estudo/gerador/conferencia";

export type TipoAfirmacao = "fato" | "numero" | "conta" | "definicao" | "proposta" | "quiz";
export const TIPOS: readonly TipoAfirmacao[] = ["fato", "numero", "conta", "definicao", "proposta", "quiz"];
export type Veredito = "comprovado" | "corrigido" | "suposicao" | "em_revisao";
/** busca | modelo | teto = tenta de novo depois · sugestao | correcao | fundamento = espera gente */
export type Pendencia = "busca" | "modelo" | "teto" | "sugestao" | "correcao" | "fundamento";
export const PENDENCIA_VOLTA: ReadonlySet<Pendencia> = new Set(["busca", "modelo", "teto"]);
export type Base = "fonte" | "conta" | "consenso" | "reuso";

export type Afirmacao = { chave: string; tipo: TipoAfirmacao; texto: string; trecho: string; busca: string; central: boolean; quizIndice?: number };
export type FonteProva = { titulo: string; url?: string; citacao?: string };

export type PapelMembro = "verificador" | "especialista" | "refutador";
export type ValorVoto = "verdadeira" | "falsa" | "incerta";
export type VotoMembro = {
  membro: string; papel: PapelMembro; modelo: string; familia: string; voto: ValorVoto; porque: string;
  /** a prova (1…n) que decide, e a frase dela */ prova?: number; citacao?: string;
  correcao?: string; conhecido?: string; teste?: string;
};
export type Suposicao = { /** o que já é conhecido, com as referências */ conhecido: string; /** o ponto exato em que a suposição começa */ ondeComeca: string; /** o que a confirmaria ou derrubaria */ teste: string };
export type Correcao = { de: string; para: string; motivo: string; aplicada: boolean };

export type Julgada = Afirmacao & {
  veredito: Veredito; base?: Base; pendencia?: Pendencia; fontes: FonteProva[]; votos: VotoMembro[];
  suposicao?: Suposicao; correcao?: Correcao;
};
export type ProvasAchadas = { provas: Prova[]; /** false = a busca FALHOU (não é o mesmo que não achar) */ ok: boolean };

/** o que a mesa do coworking vai mostrar (V4): quem falou, como votou e o que ficou decidido */
export type EventoVerificacao =
  | { tipo: "inicio"; noId: string; afirmacoes: number }
  | { tipo: "voto"; noId: string; chave: string; afirmacao: string; voto: Pick<VotoMembro, "membro" | "papel" | "voto" | "porque"> }
  | { tipo: "veredito"; noId: string; chave: string; afirmacao: string; veredito: Veredito; pendencia?: Pendencia }
  | { tipo: "fim"; noId: string; resumo: Record<Veredito, number>; chamadas: number };

export type Orcamento = { restante(): number; gastar(n: number): void };
export const txt = (x: unknown, max = 1_200): string => (typeof x === "string" ? x.replace(/\s+/g, " ").trim().slice(0, max) : "");
export const listaDe = (x: unknown, campo: string): Record<string, unknown>[] | null => {
  const l = x && typeof x === "object" ? (x as Record<string, unknown>)[campo] : null;
  return Array.isArray(l) ? l.filter((i): i is Record<string, unknown> => !!i && typeof i === "object") : null;
};
/** as palavras que contam (sem acento, minúsculas) */
export const palavras = (s: string): string[] => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().match(/[a-z0-9]+/g) ?? [];
