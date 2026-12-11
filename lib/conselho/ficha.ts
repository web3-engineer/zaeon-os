/**
 * lib/conselho/ficha.ts — a Ficha do Estudo: a interpretação concisa, acadêmica + prática (K2).
 *
 * `normalizarFicha` é PURO. `interpretarEstudo` faz 2 passos com `deps`: (a) busca acadêmica sem modelo;
 * (b) UMA chamada forte, com as fontes reais como dado. L2: a Ficha só lista no estado da arte fontes
 * que vieram da busca; o resto é hipótese.
 */
import type { Dominio } from "@/lib/estudo/gerador/tipos";
import type { RetrieveResult, RetrieveOptions } from "@/lib/scholar/retrieve";
import { extrairJson, obj, str } from "@/lib/reuniao/json";
import { REFERENCIAS, referenciaDaFamilia, referenciaPorId } from "./referencias";

export type FonteConferida = { titulo: string; ano?: number; url?: string; doi?: string };
export type Ficha = {
  academico: { area: string; subarea?: string; conceitos: string[]; pergunta: string; estadoDaArte: FonteConferida[]; lacuna: string };
  pratico: { problema: string; publico: string; podeVirar: string; inovacao: string; menorPasso: string };
  /** 1..3, refId ∈ REFERENCIAS. */
  referencias: { refId: string; porque: string }[];
  /** O que não tem fonte (L2). */
  hipoteses: string[];
};

export const SEM_ESTADO_DA_ARTE = "estado da arte não conferido";
const chave = (s: string | undefined) => (s ?? "").toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "");
const lista = (v: unknown, max: number, tam = 200): string[] =>
  (Array.isArray(v) ? v : []).map((x) => str(x, tam)).filter(Boolean).slice(0, max);

/** A fonte citada pelo modelo → a fonte REAL da busca (por DOI, URL ou título). Fora da busca = `null`. */
function conferir(f: Record<string, unknown>, fontes: FonteConferida[]): FonteConferida | null {
  const doi = chave(str(f.doi)), url = str(f.url), titulo = chave(str(f.titulo));
  return fontes.find((x) => (doi && chave(x.doi) === doi) || (url && x.url === url) || (titulo.length > 8 && chave(x.titulo) === titulo)) ?? null;
}

/** Fonte fora de `fontes` é descartada; `refId` inválido sai. Sem o mínimo (pergunta, problema, menor passo) → `null`. */
export function normalizarFicha(raw: unknown, fontes: FonteConferida[]): Ficha | null {
  const o = obj(extrairJson(raw)), a = obj(o.academico), p = obj(o.pratico);
  const pergunta = str(a.pergunta, 400), problema = str(p.problema, 400), menorPasso = str(p.menorPasso, 300);
  if (!pergunta || !problema || !menorPasso) return null;

  const estadoDaArte: FonteConferida[] = [];
  for (const f of Array.isArray(a.estadoDaArte) ? a.estadoDaArte.map(obj) : []) {
    const real = conferir(f, fontes);
    if (real && !estadoDaArte.includes(real)) estadoDaArte.push(real);
  }
  const referencias: Ficha["referencias"] = [];
  for (const r of Array.isArray(o.referencias) ? o.referencias.map(obj) : []) {
    const refId = str(r.refId, 60);
    if (referenciaPorId(refId) && !referencias.some((x) => x.refId === refId)) referencias.push({ refId, porque: str(r.porque, 300) });
  }
  const subarea = str(a.subarea, 120);
  return {
    academico: {
      area: str(a.area, 120) || "não informada", ...(subarea ? { subarea } : {}),
      conceitos: lista(a.conceitos, 5, 80), pergunta, estadoDaArte: estadoDaArte.slice(0, 5), lacuna: str(a.lacuna, 400),
    },
    pratico: { problema, publico: str(p.publico, 300), podeVirar: str(p.podeVirar, 300), inovacao: str(p.inovacao, 400), menorPasso },
    referencias: referencias.slice(0, 3),
    hipoteses: lista(o.hipoteses, 8, 300),
  };
}

const PARADAS = new Set("a o as os um uma de da do das dos e em no na nos nas para por com sem sobre como que se ao à meu minha".split(" "));
/** 2–3 consultas tiradas do título e dos objetivos, SEM modelo. */
export function consultasDoEstudo(e: { titulo: string; objetivos: string[]; rotuloDominio?: string }): string[] {
  const termos = e.titulo.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2 && !PARADAS.has(w));
  const qs = [e.titulo.trim(), termos.slice(0, 6).join(" "), (e.objetivos[0] ?? "").trim().slice(0, 120)];
  return [...new Set(qs.filter((q) => q.length > 3))].slice(0, 3);
}

const SYSTEM = `Você interpreta um ESTUDO recém-criado para um conselho de especialistas. Sua interpretação é concisa e tem dois lados: o ACADÊMICO e o PRÁTICO.
Regras invioláveis:
- As fontes listadas pelo usuário são as ÚNICAS que você pode citar em "estadoDaArte". Copie titulo/doi/url exatamente. Se nenhuma serve, deixe a lista vazia.
- Tudo o que você afirmar sem uma dessas fontes vai em "hipoteses", escrito como hipótese.
- "menorPasso" é o que a PESSOA consegue fazer nesta semana (ninguém faz por ela).
- "referencias" são 1 a 3 ids da lista de referências, do mais ao menos adequado.
Responda SÓ com JSON:
{"academico":{"area":"","subarea":"","conceitos":["3 a 5"],"pergunta":"","estadoDaArte":[{"titulo":"","ano":0,"doi":"","url":""}],"lacuna":""},
 "pratico":{"problema":"","publico":"","podeVirar":"","inovacao":"","menorPasso":""},
 "referencias":[{"refId":"","porque":""}],"hipoteses":[""]}`;

export type DepsFicha = {
  buscar: (queries: string | string[], opts?: RetrieveOptions) => Promise<RetrieveResult>;
  gerar: <T>(system: string, user: string) => Promise<T>;
};

export async function interpretarEstudo(
  e: { titulo: string; objetivos: string[]; dominio?: Dominio; arvoreResumo: string },
  d: DepsFicha,
): Promise<Ficha> {
  let fontes: FonteConferida[] = [];
  let buscaFalhou = false;
  try {
    const r = await d.buscar(consultasDoEstudo(e), { minResults: 5, prazoFonteMs: 8000 });
    fontes = r.papers.slice(0, 8).map((p) => ({
      titulo: p.title, ...(p.year ? { ano: p.year } : {}), ...(p.url ? { url: p.url } : {}), ...(p.doi ? { doi: p.doi } : {}),
    }));
  } catch { buscaFalhou = true; }

  const user = [
    `Estudo: ${e.titulo}`,
    e.objetivos.length ? `Objetivos:\n${e.objetivos.map((x) => `- ${x}`).join("\n")}` : "",
    e.dominio ? `Domínio detectado: ${e.dominio}` : "",
    e.arvoreResumo ? `Esqueleto do estudo (dado):\n${e.arvoreResumo.slice(0, 2500)}` : "",
    `Referências disponíveis (id — o que é):\n${REFERENCIAS.map((r) => `- ${r.id} — ${r.descricao}`).join("\n")}`,
    fontes.length
      ? `Fontes conferidas (as ÚNICAS que você pode citar):\n${fontes.map((f, i) => `${i + 1}. ${f.titulo}${f.ano ? ` (${f.ano})` : ""}${f.doi ? ` doi:${f.doi}` : ""}${f.url ? ` ${f.url}` : ""}`).join("\n")}`
      : "Fontes conferidas: nenhuma. Deixe \"estadoDaArte\" vazio.",
  ].filter(Boolean).join("\n\n");

  const ficha = normalizarFicha(await d.gerar<unknown>(SYSTEM, user), fontes);
  if (!ficha) throw new Error("ficha_invalida");
  if (!ficha.referencias.length) {
    const padrao = referenciaDaFamilia(e.dominio ?? "geral");
    ficha.referencias = [{ refId: padrao.id, porque: "referência padrão da família do domínio" }];
  }
  if ((buscaFalhou || !ficha.academico.estadoDaArte.length) && !ficha.hipoteses.includes(SEM_ESTADO_DA_ARTE)) {
    ficha.hipoteses = [SEM_ESTADO_DA_ARTE, ...ficha.hipoteses].slice(0, 8);
  }
  return ficha;
}
