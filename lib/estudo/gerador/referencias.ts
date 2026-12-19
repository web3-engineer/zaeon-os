/**
 * lib/estudo/gerador/referencias — as FONTES de cada lição do estudo gerado (dez/2026, pedido do Martinez: "muita
 * referência"). O desenho segue o STORM (stanford-oval/storm): pesquisar ANTES de escrever, entregar ao modelo uma lista
 * numerada de fontes reais e exigir citação [n] no texto. A seção "## Referências" é escrita AQUI, pelo código, a partir
 * do que a busca achou — o modelo só cita por número, então não há referência inventada.
 * Tudo aqui é puro, menos `buscarFontes` (que chama lib/scholar/retrieve e nunca derruba a lição).
 */
import type { Paper } from "@/lib/scholar/types";

/** quantas fontes entram no pedido da lição (mais que isso o modelo não lê com atenção) */
export const MAX_FONTES = 10;
/** com fontes à mão, a lição precisa citar pelo menos isto de fontes diferentes */
export const MIN_CITADAS = 3;

export type Fonte = { n: number; titulo: string; autores: string[]; ano?: number; veiculo?: string; doi?: string; url?: string; resumo?: string };

const limpo = (s: unknown, max: number) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** palavras que não dizem o assunto (função, meta e "estudo/introdução"), em pt e en, sem acento */
const VAZIAS = new Set(("introducao estudo estudos licao parte fase como sobre para entre pelos pelas mais menos uma umas " +
  "com sem que dos das nos nas aos este esta isso essa esse fundamentos basico basicos conceitos visao geral final pratica " +
  "the and with from using based study studies analysis approach toward towards into their about review introduction " +
  "case casos caso aplicacao aplicacoes").split(" "));
const radicais = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^a-z0-9]+/)
  .filter((w) => w.length >= 4 && !VAZIAS.has(w)).map((w) => w.slice(0, 6));

/** PURO: os radicais de assunto das consultas (a lição, o tema, a consulta em inglês) — o filtro de relevância das fontes */
export const termosDaBusca = (...consultas: (string | null | undefined)[]): Set<string> =>
  new Set(consultas.flatMap((c) => radicais(c ?? "")));

/**
 * o artigo fala do assunto? Um radical da busca no TÍTULO basta; só no resumo, precisa de 2 diferentes e um deles do
 * TEMA (laboratório dez/2026: "Estudos de caso em química" entrava num estudo de Deep Learning por um "problemas" no resumo).
 */
function falaDoAssunto(p: Paper, termos: Set<string>, doTema: Set<string>): boolean {
  if (radicais(p.title ?? "").some((r) => termos.has(r))) return true;
  const achados = new Set(radicais(`${p.title ?? ""} ${p.abstract ?? ""}`).filter((r) => termos.has(r)));
  return achados.size >= 2 && [...achados].some((r) => doTema.has(r));
}

/**
 * PURO: os artigos achados → as fontes numeradas da lição. Só entra o que tem título e autor; as mais citadas e as com
 * resumo primeiro (o modelo escreve melhor sobre o que consegue ler), sem título repetido.
 */
export function fontesDosArtigos(papers: Paper[], max = MAX_FONTES, termos?: Set<string>, doTema: Set<string> = termos ?? new Set()): Fonte[] {
  const vistos = new Set<string>();
  // laboratório dez/2026: resumo-primeiro punha artigo periférico na frente dos clássicos. Agora pesa a citação (em
  // escala log: 10× mais citado = +1) e o resumo vale um degrau; o que não fala do assunto da lição nem entra.
  const nota = (p: Paper) => Math.log10((p.citationCount ?? 0) + 1) + (p.abstract ? 1 : 0);
  return papers
    .filter((p) => limpo(p.title, 300) && !/^\s*retracted\b/i.test(p.title) && Array.isArray(p.authors) && p.authors.some((a) => limpo(a, 80)))
    .filter((p) => !termos?.size || falaDoAssunto(p, termos, doTema))
    .sort((a, b) => nota(b) - nota(a))
    .filter((p) => { const k = limpo(p.title, 300).toLowerCase(); if (vistos.has(k)) return false; vistos.add(k); return true; })
    .slice(0, max)
    .map((p, i) => ({
      n: i + 1, titulo: limpo(p.title, 300), autores: p.authors.map((a) => limpo(a, 80)).filter(Boolean),
      ...(p.year ? { ano: p.year } : {}), ...(limpo(p.venue, 160) ? { veiculo: limpo(p.venue, 160) } : {}),
      ...(limpo(p.doi, 200) ? { doi: limpo(p.doi, 200) } : {}),
      ...(limpo(p.url, 400) || p.arxivId ? { url: limpo(p.url, 400) || `https://arxiv.org/abs/${p.arxivId}` } : {}),
      ...(limpo(p.abstract, 600) ? { resumo: limpo(p.abstract, 600) } : {}),
    }));
}

/** "Vaswani, A. et al." — os 3 primeiros autores e "et al." */
const autoria = (autores: string[]) => (autores.length > 3 ? `${autores.slice(0, 3).join(", ")} et al.` : autores.join(", "));

/** PURO: o bloco que vai no pedido ao modelo (a lista que ele pode citar) */
export function fontesNoPedido(fontes: Fonte[]): string {
  if (!fontes.length) return "";
  const linhas = fontes.map((f) => `[${f.n}] ${autoria(f.autores)} (${f.ano ?? "s.d."}). ${f.titulo}.${f.veiculo ? ` ${f.veiculo}.` : ""}${f.resumo ? `\n    Resumo: ${f.resumo}` : ""}`);
  return `FONTES (reais, achadas na busca acadêmica — cite pelo número entre colchetes, ex.: [2] ou [1, 4]):\n${linhas.join("\n")}`;
}

/** PURO: os números citados no texto ([2], [1, 4], [3-5]) que existem na lista de fontes */
export function citadasNoTexto(texto: string, total: number): Set<number> {
  const out = new Set<number>();
  for (const m of texto.matchAll(/\[(\d{1,2}(?:\s*[-–,]\s*\d{1,2})*)\]/g)) {
    for (const parte of m[1]!.split(",")) {
      const [a, b] = parte.split(/[-–]/).map((x) => Number(x.trim()));
      for (let n = a!; n <= (b ?? a!); n++) if (n >= 1 && n <= total) out.add(n);
    }
  }
  return out;
}

/** uma referência por linha, no jeito de ler (autores, ano, título, veículo, link) */
export function referenciaFormatada(f: Fonte): string {
  const link = f.doi ? `https://doi.org/${f.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//, "")}` : f.url;
  return `${autoria(f.autores)} (${f.ano ?? "s.d."}). **${f.titulo}**.${f.veiculo ? ` _${f.veiculo}_.` : ""}${link ? ` ${link}` : ""}`;
}

/**
 * PURO: o fim da lição. "## Referências" com as citadas, NA NUMERAÇÃO do texto (o [3] do texto é o 3. daqui), e
 * "## Para ir além" com as que a busca achou e o texto não usou. Sem fontes: nada (a lição não ganha seção vazia).
 */
export function secaoDeReferencias(texto: string, fontes: Fonte[]): string {
  if (!fontes.length) return "";
  const citadas = citadasNoTexto(texto, fontes.length);
  const usadas = fontes.filter((f) => citadas.has(f.n));
  const outras = fontes.filter((f) => !citadas.has(f.n)).slice(0, 5);
  const partes: string[] = [];
  if (usadas.length) partes.push(`## Referências\n\n${usadas.map((f) => `${f.n}. ${referenciaFormatada(f)}`).join("\n")}`);
  if (outras.length) partes.push(`## Para ir além\n\n${outras.map((f) => `- ${referenciaFormatada(f)}`).join("\n")}`);
  return partes.join("\n\n");
}

/** o modelo às vezes escreve a sua própria "## Referências" (com coisa inventada): sai, a de verdade entra no lugar */
export const semReferenciasDoModelo = (texto: string): string =>
  texto.replace(/\n##\s+(Refer[êe]ncias|Bibliografia|Fontes|Para ir al[ée]m|Leituras?[^\n]*)\b[\s\S]*?(?=\n##\s|$)/gi, "").trim();

/**
 * a consulta ACADÊMICA EM INGLÊS da lição (laboratório dez/2026: buscar "Arquiteturas Clássicas Deep Learning" em
 * português trazia só artigos brasileiros de aplicação; os clássicos — LeCun 2015, Vaswani 2017 — estão em inglês).
 * Modelo curto, 6 s; null se não vier (a busca segue em português).
 */
async function consultaEmIngles(licao: string, tema: string): Promise<string | null> {
  const { gerarPapelJson } = await import("@/lib/llm/papeis");
  const { valor } = await gerarPapelJson<{ consulta?: unknown }>("curto", {
    system: "Você converte o título de uma lição num termo de busca acadêmica em INGLÊS (3 a 8 palavras técnicas, os nomes " +
      "que os artigos clássicos da área usam). Responda SOMENTE JSON: {\"consulta\":\"...\"}",
    user: `Tema do estudo: ${tema.slice(0, 200)}\nLição: ${licao.slice(0, 200)}`,
    temperature: 0, timeoutMs: 6_000,
    ctx: { agentKey: "aura", surface: "estudos", userId: "estudo", phase: "estudo-fontes-consulta" },
  });
  const c = typeof valor?.consulta === "string" ? valor.consulta.replace(/\s+/g, " ").trim().slice(0, 160) : "";
  return c.length >= 3 ? c : null;
}

type Retrieve = (qs: string[], o: { domain?: string; minResults: number; prazoFonteMs: number }) => Promise<{ papers: Paper[] }>;

/**
 * a busca das fontes da lição: a consulta em inglês, a lição + o tema, e o tema sozinho; fica só o que fala do assunto,
 * os mais citados primeiro. Nunca lança (sem fonte, a lição sai sem citação).
 */
export async function buscarFontes(licao: string, tema: string, dominio?: string,
  deps: { consulta?: (licao: string, tema: string) => Promise<string | null>; retrieve?: Retrieve; classicos?: (q: string) => Promise<Paper[]> } = {}): Promise<Fonte[]> {
  try {
    const ingles = await (deps.consulta ?? consultaEmIngles)(licao, tema).catch(() => null);
    const retrieve: Retrieve = deps.retrieve ?? (async (qs, o) => (await import("@/lib/scholar/retrieve")).retrievePapers(qs, o));
    const classicos = deps.classicos ?? (async (q: string) => (await (await import("@/lib/scholar/sources/openalex")).searchOpenAlexClassicos(q)).papers);
    const qs = [ingles, `${licao} ${tema}`.slice(0, 200), tema.slice(0, 200)].filter((q): q is string => !!q);
    // a busca de sempre + os mais citados do assunto (em inglês), em paralelo; a nota (citação em log) põe os clássicos na frente
    const [r, cl] = await Promise.all([
      retrieve(qs, { domain: dominio, minResults: 8, prazoFonteMs: 9_000 }),
      ingles ? classicos(ingles).catch(() => [] as Paper[]) : Promise.resolve([] as Paper[]),
    ]);
    return fontesDosArtigos([...cl, ...r.papers], MAX_FONTES, termosDaBusca(licao, tema, ingles), termosDaBusca(tema));
  } catch (e) {
    console.warn("[estudo-gerar] busca de fontes falhou:", (e as Error)?.message);
    return [];
  }
}
