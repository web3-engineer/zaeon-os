/**
 * lib/estudo/gerador/esqueleto — o ESQUELETO do estudo do grupo, numa chamada só ao modelo forte: as 4 fases fixas com
 * as lições, as partes do projeto (o mapa) e as tarefas do projeto final. O que o modelo devolve é NORMALIZADO
 * (fases fixas, 2–5 lições, tetos, tipos do adaptador) e sempre ganha a tarefa "Entrega final".
 */
import type { GenJson } from "@/lib/map/gatekeeper";
import { adaptadorDe } from "./adaptadores";
import { ErroGerador, gerarForte } from "./modelo";
import { ehIntroducao } from "./didatica";
import { FASES, type Adaptador, type Dominio, type TipoProva } from "./tipos";

export type LicaoGerada = { titulo: string; objetivo: string; /** o conceito mais difícil da fase (vídeo próprio + curadoria do YouTube — ./chave) */ chave?: boolean };
export type ParteGerada = { nome: string; tipo: string; fase: 1 | 2 | 3; filhos: { nome: string; tipo: string }[] };
export type TarefaGerada = { titulo: string; descricao: string; criterio: string; tipoProva: TipoProva; peso: 1 | 2 | 3; parte?: string };
export type Esqueleto = { titulo: string; fases: { titulo: string; licoes: LicaoGerada[] }[]; partes: ParteGerada[]; tarefas: TarefaGerada[] };

const MAX_TITULO = 120, MAX_TEXTO = 400, MAX_LICOES = 6, MAX_PARTES = 12, MAX_FILHOS = 8, MAX_TAREFAS = 12;
export const ENTREGA_FINAL = "Entrega final";
export const INTRO_OBJETIVO = "O panorama do estudo: do que trata, por que importa, a história, o mapa das fases, os pré-requisitos e o vocabulário.";

const txt = (x: unknown, max: number): string => (typeof x === "string" ? x.trim().slice(0, max) : "");
const lista = (x: unknown): Record<string, unknown>[] => (Array.isArray(x) ? x.filter((i) => i && typeof i === "object") : []);

export function normalizarEsqueleto(raw: unknown, ad: Adaptador, tema: string): Esqueleto | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const fasesRaw = lista(r.fases);
  if (fasesRaw.length < FASES.length) return null;
  const fases: Esqueleto["fases"] = [];
  for (let i = 0; i < FASES.length; i++) {
    const licoes = lista(fasesRaw[i].licoes)
      .map((l) => ({ titulo: txt(l.titulo, MAX_TITULO), objetivo: txt(l.objetivo, MAX_TEXTO), ...(l.chave === true ? { chave: true } : {}) }))
      .filter((l) => l.titulo)
      .slice(0, MAX_LICOES);
    if (licoes.length < 2) return null;
    fases.push({ titulo: FASES[i], licoes });
  }
  // dez/2026: todo estudo começa pela INTRODUÇÃO (o capítulo 1: história, mapa da trilha, vocabulário, leituras de base).
  // Se o modelo não pôs, entra aqui, na frente do Fundamento; se pôs em outro lugar da fase, sobe para o 1º lugar.
  const titulo = txt(r.titulo, MAX_TITULO) || tema.trim().slice(0, MAX_TITULO);
  const f0 = fases[0]!.licoes;
  const i = f0.findIndex((l) => ehIntroducao(l.titulo));
  if (i > 0) f0.unshift(...f0.splice(i, 1));
  else if (i < 0) f0.unshift({ titulo: `Introdução: ${titulo}`.slice(0, MAX_TITULO), objetivo: INTRO_OBJETIVO });
  const tipoParte = (t: unknown, padrao: string) => (typeof t === "string" && ad.tiposDeParte.includes(t) ? t : padrao);
  const partes: ParteGerada[] = lista(r.partes).map((p) => ({
    nome: txt(p.nome, MAX_TITULO),
    tipo: tipoParte(p.tipo, ad.tiposDeParte[0]),
    fase: (p.fase === 1 || p.fase === 2 || p.fase === 3 ? p.fase : 1) as 1 | 2 | 3,
    filhos: lista(p.filhos).map((f) => ({ nome: txt(f.nome, MAX_TITULO), tipo: tipoParte(f.tipo, ad.tiposDeParte[1] ?? ad.tiposDeParte[0]) })).filter((f) => f.nome).slice(0, MAX_FILHOS),
  })).filter((p) => p.nome).slice(0, MAX_PARTES);
  const tarefas: TarefaGerada[] = lista(r.tarefas)
    .map((t) => ({
      titulo: txt(t.titulo, MAX_TITULO), descricao: txt(t.descricao, MAX_TEXTO), criterio: txt(t.criterio, MAX_TEXTO),
      tipoProva: (typeof t.tipoProva === "string" && (ad.tiposDeProva as string[]).includes(t.tipoProva) ? t.tipoProva : ad.tiposDeProva[0]) as TipoProva,
      peso: (t.peso === 1 || t.peso === 2 || t.peso === 3 ? t.peso : 1) as 1 | 2 | 3,
      ...(txt(t.parte, MAX_TITULO) ? { parte: txt(t.parte, MAX_TITULO) } : {}),
    }))
    .filter((t) => t.titulo && t.titulo.toLowerCase() !== ENTREGA_FINAL.toLowerCase())
    .slice(0, MAX_TAREFAS);
  tarefas.push({ titulo: ENTREGA_FINAL, descricao: "O projeto do grupo pronto, com a prova final.", criterio: "A prova final deste tipo de projeto, aceita pelo Fiscal.", tipoProva: ad.provaFinal, peso: 3 });
  return { titulo, fases, partes, tarefas };
}

const ESQUEMA = 'Responda SOMENTE JSON: {"titulo":"...","fases":[{"titulo":"...","licoes":[{"titulo":"...","objetivo":"...","chave":false}]}],' +
  '"partes":[{"nome":"...","tipo":"...","fase":1,"filhos":[{"nome":"...","tipo":"..."}]}],' +
  '"tarefas":[{"titulo":"...","descricao":"...","criterio":"...","tipoProva":"...","peso":1,"parte":"..."}]}';

export async function gerarEsqueleto(tema: string, dominio: Dominio, a: { userId: string; gen?: GenJson }): Promise<Esqueleto> {
  const ad = adaptadorDe(dominio);
  const gen: GenJson = a.gen ?? (<T,>(s: string, u: string, o?: { timeoutMs?: number }) => gerarForte<T>(s, u, { timeoutMs: o?.timeoutMs ?? 40_000, userId: a.userId, fase: "esqueleto" }));
  const system = `${ad.promptEsqueleto}\n${ESQUEMA}`;
  const user = `Tema do estudo: ${tema.trim().slice(0, 200)}`;
  for (let i = 0; i < 2; i++) {
    const e = normalizarEsqueleto(await gen<unknown>(system, user, { temperature: 0.5, timeoutMs: 40_000 }), ad, tema);
    if (e) return e;
  }
  throw new ErroGerador("formato");
}
