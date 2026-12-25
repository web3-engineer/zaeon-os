/**
 * lib/estudo/resultado — o RESULTADO da pessoa em cada lição (dez/2026): até que card foi, quanto tempo passou e o que
 * respondeu. Mora junto do progresso, na conta dela (User.progressoEstudos → [estudo].licoes). PURO.
 * A resposta conta pela 1ª vez: quem errou duas e acertou fica com "2 erros", e refazer a lição não apaga isso.
 */
import { liso, separarPalco, passosDaLicao, type Passo } from "./passos";
import { secoesDoMarkdown } from "./secoes";
import { videoDoConteudo } from "./gerador/video";
import type { Arquivo, NoEstudo } from "./tipos";

export type ResultadoLicao = {
  /** cards abertos, e quantos a lição tem */
  vistos: number; total: number;
  /** segundos com a lição aberta */
  seg: number;
  /** pergunta → erros antes de acertar (0 = de primeira); negativo = ainda não acertou, com tantos erros */
  resp: Record<string, number>;
};
export type EventoLicao = { vistos?: number; total?: number; seg?: number; resposta?: { pergunta: string; acertou: boolean } };
export const VAZIO: ResultadoLicao = { vistos: 0, total: 0, seg: 0, resp: {} };

const MAX_CARDS = 500, MAX_SEG = 36_000, MAX_RESP = 60, MAX_ERROS = 99;

/** a pergunta pelo texto dela (o quiz pode ser editado ou mudar de ordem) */
export function chaveDaPergunta(pergunta: string): string {
  let h = 5381;
  for (const c of liso(pergunta)) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0;
  return h.toString(36);
}

/** o que aconteceu agora → o resultado novo */
export function anotar(r: ResultadoLicao | undefined, e: EventoLicao): ResultadoLicao {
  const a = r ?? VAZIO, resp = { ...a.resp };
  if (e.resposta) {
    const k = chaveDaPergunta(e.resposta.pergunta), antes = resp[k];
    if (antes === undefined || antes < 0) { const erros = Math.abs(antes ?? 0); resp[k] = e.resposta.acertou ? erros : -Math.min(MAX_ERROS, erros + 1); }
  }
  return { vistos: Math.max(a.vistos, e.vistos ?? 0), total: e.total ?? a.total, seg: Math.max(a.seg, e.seg ?? 0), resp };
}

/** o que veio de fora (banco ou rede) → um resultado limpo; lixo vira null */
export function limparResultado(x: unknown): ResultadoLicao | null {
  if (!x || typeof x !== "object" || Array.isArray(x)) return null;
  const v = x as Record<string, unknown>, n = (y: unknown, max: number) => (typeof y === "number" && Number.isFinite(y) && y > 0 ? Math.min(max, Math.round(y)) : 0);
  const resp: Record<string, number> = {};
  if (v.resp && typeof v.resp === "object" && !Array.isArray(v.resp)) {
    for (const [k, e] of Object.entries(v.resp).slice(0, MAX_RESP)) if (/^[a-z0-9]{1,8}$/.test(k) && Number.isInteger(e) && Math.abs(e as number) <= MAX_ERROS) resp[k] = e as number;
  }
  return { vistos: n(v.vistos, MAX_CARDS), total: n(v.total, MAX_CARDS), seg: n(v.seg, MAX_SEG), resp };
}

/** o guardado com o que chegou (dois aparelhos): nunca anda para trás, e a pergunta já acertada não muda */
export function juntar(antes: ResultadoLicao | undefined, novo: ResultadoLicao): ResultadoLicao {
  if (!antes) return novo;
  const resp = { ...antes.resp };
  for (const [k, e] of Object.entries(novo.resp)) if (resp[k] === undefined || (resp[k] < 0 && (e >= 0 || e < resp[k]))) resp[k] = e;
  return { vistos: Math.max(antes.vistos, novo.vistos), total: novo.total || antes.total, seg: Math.max(antes.seg, novo.seg), resp: Object.fromEntries(Object.entries(resp).slice(0, MAX_RESP)) };
}

/* ── o tempo previsto ─────────────────────────────────────────────────────────────────────────────────────────── */

const PALAVRAS_POR_MIN = 170;
/** minutos previstos: ler o texto + pensar em cada pergunta + olhar cada visual (o código e a fórmula não contam como leitura) */
export function minutosDaLicao(passos: readonly Passo[], visuais: number): number {
  let palavras = 0, perguntas = 0;
  for (const p of passos) {
    if (p.tipo === "texto") palavras += p.md.replace(/```[\s\S]*?```/g, " ").replace(/\$\$[\s\S]*?\$\$/g, " ").split(/\s+/).filter((w) => /[\p{L}\d]/u.test(w)).length;
    else if (p.tipo === "pergunta") perguntas++;
  }
  return Math.min(60, Math.max(3, Math.round(palavras / PALAVRAS_POR_MIN + perguntas * 0.6 + visuais * 0.5)));
}
/** 372 → "6:12" */
export const relogio = (seg: number): string => { const s = Math.max(0, Math.round(seg)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
/** 372 → "6 min"; 4000 → "1 h 7 min" */
export function duracao(seg: number): string {
  const m = Math.round(seg / 60);
  return m < 1 ? "menos de 1 min" : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`;
}

/* ── a página do resumo ───────────────────────────────────────────────────────────────────────────────────────── */

export type PerguntaNoResumo = { pergunta: string; /** como em `resp`; undefined = não respondeu */ erros?: number };
export type LicaoNoResumo = {
  id: string; numero: string; titulo: string; feita: boolean; aberta: boolean;
  vistos: number; total: number; seg: number; topicos: string[]; perguntas: PerguntaNoResumo[];
};
export type ResumoDoEstudo = {
  fases: { id: string; titulo: string; licoes: LicaoNoResumo[] }[];
  licoes: number; feitas: number; seg: number;
  /** respondidas = acertadas (com ou sem erro antes) + tentadas; dePrimeira = sem nenhum erro */
  respondidas: number; dePrimeira: number;
};

const semMarca = (s: string): string => s.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/\s*\[\d[\d\s,–-]*\]/g, "").trim();
/** os pontos principais do texto de uma lição: os tópicos da parte "Resumo"; sem ela, o 1º parágrafo */
export function topicosDaLicao(arquivos: readonly Pick<Arquivo, "tipo" | "nome" | "conteudo">[], max = 3): string[] {
  const texto = arquivos.find((a) => a.tipo === "texto" && !/^quiz\b/i.test(a.nome) && !videoDoConteudo(a.conteudo))?.conteudo;
  if (!texto) return [];
  const partes = secoesDoMarkdown(texto), corpo = (t: string) => t.replace(/```[\s\S]*?```/g, "").replace(/^#{1,6} .*$/gm, "");
  const resumo = partes.find((s) => /^(resumo|resumindo|em resumo|recapitulando)\b/i.test(s.titulo ?? ""));
  const itens = resumo ? [...corpo(resumo.texto).matchAll(/^\s*(?:[-*+]|\d+[.)])\s+(.+)$/gm)].map((m) => semMarca(m[1]!)).filter(Boolean) : [];
  if (itens.length) return itens.slice(0, max);
  const p = partes.map((s) => corpo(s.texto).split(/\n{2,}/).map((x) => x.trim()).find((x) => x.length > 40 && !/^[|>*+-]|^\d+[.)]|^\$\$/.test(x))).find(Boolean);
  if (!p) return [];
  const limpo = semMarca(p.replace(/\s+/g, " "));
  if (limpo.length <= 280) return [limpo];
  const corte = limpo.slice(0, 280), fim = Math.max(corte.lastIndexOf(". "), corte.lastIndexOf("? "));
  return [fim > 100 ? corte.slice(0, fim + 1) : `${corte.slice(0, corte.lastIndexOf(" "))}…`];
}

export function resumoDoEstudo(arvore: readonly NoEstudo[], feitas: ReadonlySet<string>, resultados: Readonly<Record<string, ResultadoLicao>>, arquivosDa: (id: string) => readonly Arquivo[]): ResumoDoEstudo {
  const out: ResumoDoEstudo = { fases: [], licoes: 0, feitas: 0, seg: 0, respondidas: 0, dePrimeira: 0 };
  arvore.forEach((m, i) => {
    if (m.tipo !== "modulo") return;
    const licoes = m.filhos.flatMap((l, j): LicaoNoResumo[] => {
      if (l.tipo !== "licao") return [];
      const r = resultados[l.id], feita = feitas.has(l.id), aberta = feita || !!r?.vistos, arqs = arquivosDa(l.id);
      const { cards } = separarPalco(passosDaLicao(arqs), arqs);
      const perguntas = cards.flatMap((c): PerguntaNoResumo[] => { if (c.tipo !== "pergunta") return []; const erros = r?.resp[chaveDaPergunta(c.q.pergunta)]; return [{ pergunta: c.q.pergunta, ...(erros === undefined ? {} : { erros }) }]; });
      const respondidas = perguntas.filter((p) => p.erros !== undefined);
      out.licoes++; out.seg += r?.seg ?? 0; if (feita) out.feitas++;
      out.respondidas += respondidas.length; out.dePrimeira += respondidas.filter((p) => p.erros === 0).length;
      return [{ id: l.id, numero: `${i + 1}.${j + 1}`, titulo: l.titulo, feita, aberta, vistos: feita ? cards.length : Math.min(r?.vistos ?? 0, cards.length), total: cards.length, seg: r?.seg ?? 0, topicos: aberta ? topicosDaLicao(arqs) : [], perguntas }];
    });
    if (licoes.length) out.fases.push({ id: m.id, titulo: m.titulo, licoes });
  });
  return out;
}
