/**
 * MEUS ESTUDOS — o HARNESS no servidor: chama o PERCURSOR (o Cérebro — lib/map: classifica o tema e devolve os passos)
 * e a RESPOSTA CERTEIRA (lib/scholar: busca nas bases acadêmicas, abre o texto, sintetiza e CONFERE cada citação no
 * texto do artigo — `assembleResults`/`verifyQuote`). Sem sessão do Scholar: só o resultado vira cards no board
 * (lib/estudos/harness).
 */
import { BACKBONE_SYSTEM, backboneFallback, classificarTopico, promptBackbone } from "@/lib/map/generateMap";
import { GEMINI_MODEL_FLASH } from "@/lib/ai/model";
import type { PassoPercurso, RespostaCerteira } from "@/lib/estudos/harness";
import type { Progresso } from "@/lib/estudos/progresso";

/** a etapa da Resposta certeira que quebrou — só o NOME vai pro aluno; o motivo real fica no log do servidor */
export type EtapaResposta = "planejar" | "buscar" | "escrever" | "montar" | "salvar";
export const NOME_ETAPA: Record<EtapaResposta, string> = {
  planejar: "planejar a busca", buscar: "buscar os artigos", escrever: "escrever a resposta", montar: "montar os cards", salvar: "salvar no board",
};

export class ErroEtapa extends Error {
  constructor(readonly etapa: EtapaResposta, causa: unknown) {
    super(`${etapa}: ${causa instanceof Error ? causa.message : String(causa)}`);
    this.name = "ErroEtapa";
  }
}

/** o que o aluno lê: o botão certo e, na Resposta certeira, a etapa (só o nome, nunca o detalhe interno) */
export function mensagemDeFalha(acao: "percurso" | "resposta", etapa: EtapaResposta | null): string {
  if (acao === "percurso") return "Não deu para gerar o percurso agora — tente de novo.";
  return etapa ? `A Resposta certeira não respondeu agora (etapa: ${NOME_ETAPA[etapa]}) — tente de novo.` : "A Resposta certeira não respondeu agora — tente de novo.";
}

/** roda uma etapa; se ela quebrar, o erro sobe com o nome dela (a rota usa pra "montar" e "salvar") */
export async function etapa<T>(nome: EtapaResposta, fn: () => T | Promise<T>): Promise<T> {
  try { return await fn(); } catch (e) { throw e instanceof ErroEtapa ? e : new ErroEtapa(nome, e); }
}

// ---------------------------------------------------------------------------------------------------------------
// #909: a IA nem sempre devolve o JSON no formato pedido. Com o Hugging Face como principal, chegam lacunas como
// objetos ({question: "…"}), evidências sem "claim", "evidence" como texto, "queries" como texto… Antes, qualquer
// um desses quebrava DEPOIS da síntese (fora do plano B) e virava 502. Aqui o que veio é LIMPO: o que tem texto
// é aproveitado (a resposta COM fontes continua), o que não tem é descartado.
// ---------------------------------------------------------------------------------------------------------------
const texto = (v: unknown): string => (typeof v === "string" ? v.trim() : typeof v === "number" && Number.isFinite(v) ? String(v) : "");
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
/** o primeiro campo com texto entre os nomes que os modelos costumam usar */
const primeiroTexto = (v: unknown, chaves: readonly string[]): string => {
  if (typeof v === "string" || typeof v === "number") return texto(v);
  const o = obj(v);
  for (const k of chaves) { const t = texto(o[k]); if (t) return t; }
  return "";
};
/** lista de verdade: array como veio; um item solto vira lista de um; o resto, vazio */
const lista = (v: unknown): unknown[] => (Array.isArray(v) ? v : v == null || v === "" ? [] : [v]);

const CHAVES_CLAIM = ["claim", "afirmacao", "afirmação", "statement", "finding", "text"] as const;
const CHAVES_QUOTE = ["quote", "citacao", "citação", "trecho", "excerpt", "evidence"] as const;
const CHAVES_LACUNA = ["question", "pergunta", "rq", "title", "titulo", "título", "text", "texto", "description", "descricao", "descrição"] as const;

export type SinteseLimpa = {
  answer: string;
  evidence: { paperId: string; claim: string; quote: string; confidence: "high" | "medium" | "low" }[];
  insights: { summary: string; trends: string[]; contradictions: string[] };
  gaps: { description: string; rqCards: string[] };
};

/** a síntese da IA → o formato que o resto do código espera, sem nada que quebre (#909) */
export function limparSintese(raw: unknown): SinteseLimpa {
  const r = obj(raw);
  const evidence = lista(r.evidence).flatMap((e) => {
    const o = obj(e);
    const paperId = texto(o.paperId ?? o.paper_id ?? o.paper ?? o.id), claim = primeiroTexto(o, CHAVES_CLAIM), quote = primeiroTexto(o, CHAVES_QUOTE);
    if (!paperId || !claim || !quote) return [];
    const c = texto(o.confidence).toLowerCase();
    return [{ paperId, claim, quote, confidence: (c === "high" || c === "low" ? c : "medium") as "high" | "medium" | "low" }];
  });
  // gaps pode vir objeto ({description, rqCards}), lista (as próprias lacunas) ou texto (só a descrição)
  const g = r.gaps;
  const brutas = Array.isArray(g) ? g : lista(obj(g).rqCards ?? obj(g).questions ?? obj(g).perguntas);
  const rqCards = [...new Set(brutas.map((x) => primeiroTexto(x, CHAVES_LACUNA)).filter(Boolean))];
  const ins = obj(r.insights);
  const textos = (v: unknown) => lista(v).map((x) => primeiroTexto(x, CHAVES_LACUNA)).filter(Boolean);
  return {
    answer: primeiroTexto(r.answer, ["text", "texto", "summary"]),
    evidence,
    insights: { summary: texto(ins.summary), trends: textos(ins.trends), contradictions: textos(ins.contradictions) },
    gaps: { description: typeof g === "string" ? g.trim() : texto(obj(g).description), rqCards },
  };
}

type ArtigoComTexto = { id: string; title?: unknown; doi?: unknown; retrievedText?: { paragraphs?: unknown } };
type Verificar = (quote: string, rt: never) => { verified: boolean };
/** o código do artigo sem prefixo nem maiúscula: "https://openalex.org/W1" = "W1", "doi:10.1/X" = "10.1/x" */
const semPrefixo = (v: unknown) => texto(v).toLowerCase()
  .replace(/^https?:\/\/(dx\.)?(doi\.org|openalex\.org|arxiv\.org\/abs)\//, "").replace(/^(doi|arxiv|openalex|pmid|pmc)\s*:\s*/, "").trim();

/** o artigo a que a IA se refere: código exato, código sem prefixo, DOI, número na lista ("1", "paper 2") ou título */
export function acharArtigo<P extends ArtigoComTexto>(ref: string, artigos: readonly P[]): P | undefined {
  const exato = artigos.find((p) => p.id === ref); if (exato) return exato;
  const r = semPrefixo(ref); if (!r) return undefined;
  const porCodigo = artigos.find((p) => semPrefixo(p.id) === r || (texto(p.doi) && semPrefixo(p.doi) === r)); if (porCodigo) return porCodigo;
  const n = /^\D{0,12}(\d{1,2})$/.exec(r)?.[1];
  if (n !== undefined) { const i = Number(n); return artigos[i >= 1 && i <= artigos.length ? i - 1 : i === 0 ? 0 : -1]; }
  return artigos.find((p) => { const t = semPrefixo(p.title); return t.length > 8 && (t === r || t.includes(r) || r.includes(t)); });
}

/**
 * #909, menos resposta sem fonte: a CONFERÊNCIA continua rígida (o trecho tem de existir no texto do artigo), mas a
 * IA errar o CÓDIGO do artigo não derruba mais uma citação verdadeira. 1) acha o artigo pelo código mesmo fora do
 * formato; 2) se o trecho não está naquele artigo, procura nos outros — se está em algum, a citação é dele.
 */
export function atribuirFontes<E extends { paperId: string; quote: string }>(evidencias: readonly E[], artigos: readonly ArtigoComTexto[], verificar: Verificar): E[] {
  const confere = (quote: string, p: ArtigoComTexto | undefined) => {
    const rt = p?.retrievedText;
    if (!rt || !Array.isArray(rt.paragraphs) || !rt.paragraphs.length) return false;
    try { return verificar(quote, rt as never).verified; } catch { return false; }
  };
  return evidencias.map((e) => {
    const citado = acharArtigo(e.paperId, artigos);
    if (confere(e.quote, citado)) return { ...e, paperId: citado!.id };
    const outro = artigos.find((p) => p !== citado && confere(e.quote, p));
    return { ...e, paperId: (outro ?? citado)?.id ?? e.paperId };
  });
}

/** o plano da busca → só consultas com texto; sem nenhuma, busca pelo próprio tema (#909) */
export function limparPlano(plan: unknown, tema: string): { queries: string[]; domain: string } {
  const p = obj(plan);
  const queries = [...new Set(lista(p.queries).map(texto).filter(Boolean))].slice(0, 4);
  return { queries: queries.length ? queries : [tema], domain: texto(p.domain) };
}

// ---------------------------------------------------------------------------------------------------------------
// #919 (item 13): no teste do #909 as fontes eram APOSTILAS de curso no meio dos artigos. A busca (as bases do
// Scholar) continua a mesma; aqui só muda QUAIS dos achados a Resposta certeira lê: primeiro o que tem cara de
// artigo publicado (revista, DOI, citado por outros); apostila, notas de aula e slides vão para o fim da fila.
// ---------------------------------------------------------------------------------------------------------------
const MATERIAL_DE_AULA = /(?<!\p{L})(apostilas?|notas? de aula|material did[áa]tico|caderno de (atividades|exerc[íi]cios)|slides?|lecture notes?|course notes?|class notes?|handouts?|syllabus|tutorial)(?!\p{L})/iu;

type Achado = { title?: unknown; venue?: unknown; doi?: unknown; citationCount?: unknown };
/** quanto o achado parece artigo publicado: revista (+2), DOI (+2), citado (+1); material de aula no título ou na revista: −5 */
export function pesoDeArtigo(p: Achado): number {
  const venue = texto(p.venue), cit = typeof p.citationCount === "number" ? p.citationCount : 0;
  let n = (venue ? 2 : 0) + (texto(p.doi) ? 2 : 0) + (cit > 0 ? 1 : 0);
  if (MATERIAL_DE_AULA.test(`${texto(p.title)} ${venue}`)) n -= 5;
  return n;
}
/** os achados com artigo antes de apostila; empate mantém a ordem da busca (que já vem por relevância) */
export function artigosPrimeiro<P extends Achado>(achados: readonly P[]): P[] {
  return achados.map((p, i) => ({ p, i, n: pesoDeArtigo(p) })).sort((a, b) => b.n - a.n || a.i - b.i).map((x) => x.p);
}

/** #919 (item 13): a resposta curta para o título do card — a 1ª frase da resposta da IA, até 180 letras.
 *  Menos de 20 letras não é resposta ("ok", "sim"): fica o título de antes (a afirmação conferida). */
export function respostaCurta(answer: string): string {
  const t = answer.replace(/\s+/g, " ").trim(); if (t.length < 20) return "";
  const frase = /^(.{20,}?[.!?])(\s|$)/.exec(t)?.[1] ?? t;
  return frase.length <= 180 ? frase : `${frase.slice(0, 179).replace(/\s+\S*$/, "")}…`;
}

/** FÓRUM — "Perguntar à IA": responde a pergunta no contexto do tema (texto corrido, curto, em português) */
export async function responderNoTema(contexto: string, pergunta: string): Promise<string> {
  const { geminiJson } = await import("@/lib/scholar/gemini");
  const r = await geminiJson<{ resposta?: unknown }>(
    "Você é a tutora de um fórum de estudos. Responda em português do Brasil, direto e didático, em até 6 parágrafos curtos, sem inventar fontes. Responda JSON {\"resposta\": string}.",
    `Tema e contexto do fórum:\n${contexto || "(sem contexto)"}\n\nPergunta: ${pergunta.slice(0, 1000)}`,
    { temperature: 0.4, model: GEMINI_MODEL_FLASH, timeoutMs: 40_000 },
  );
  return typeof r?.resposta === "string" ? r.resposta : "";
}

/** os passos do percurso pro tema (o mesmo percursor do Cérebro; se o modelo falhar, o caminho genérico do arquétipo) */
export async function gerarPassos(tema: string): Promise<PassoPercurso[]> {
  const c = await classificarTopico(tema);
  try {
    const { geminiJson } = await import("@/lib/scholar/gemini");
    const raw = await geminiJson<{ passos?: unknown }>(BACKBONE_SYSTEM, promptBackbone(c, tema, []), { temperature: 0.3, model: GEMINI_MODEL_FLASH, timeoutMs: 30_000 });
    const lista = Array.isArray(raw?.passos) ? raw.passos : Array.isArray(raw) ? (raw as unknown[]) : [];
    const passos = lista.map((p): PassoPercurso | null => {
      const o = p as Record<string, unknown>, label = typeof p === "string" ? p : typeof o?.label === "string" ? o.label : "";
      if (!label.trim()) return null;
      const corpo = typeof o?.corpo === "string" ? o.corpo : typeof o?.resumo === "string" ? o.resumo : undefined;
      return { label: label.trim(), corpo, tipo: typeof o?.tipo === "string" ? o.tipo : undefined };
    }).filter((p): p is PassoPercurso => p !== null);
    if (passos.length) return passos;
  } catch { /* cai no caminho genérico */ }
  return backboneFallback(c.tipoTopico, tema);
}

/** a resposta certeira pro tema: o que foi CONFIRMADO no texto dos artigos, o que a checagem derrubou e as lacunas */
export async function respostaCerteira(tema: string, avisar: (p: Progresso) => void = () => {}): Promise<RespostaCerteira> {
  const [{ planQuery, synthesize }, { retrievePapers, MIN_RESULTS }, { resolveFullText }, { assembleResults }, { mapLimit }, { responderSemFontes }] = await Promise.all([
    import("@/lib/scholar/synthesize"), import("@/lib/scholar/retrieve"), import("@/lib/scholar/fulltext"), import("@/lib/scholar/assemble"), import("@/lib/scholar/http"), import("@/lib/scholar/semFontes"),
  ]);
  avisar({ etapa: "planejar" });
  // planQuery já tem plano B (segue com o próprio tema); limparPlano cobre o JSON fora do formato
  const plan = limparPlano(await etapa("planejar", () => planQuery(tema)), tema);
  const semFontes = async () => {
    avisar({ etapa: "escrever" });
    const sf = await etapa("escrever", () => responderSemFontes(tema));
    return { confirmadas: [], derrubadas: [], lacunas: [], artigos: [], semFontes: sf.answer };
  };
  // as bases acadêmicas fora do ar não deixam o aluno sem resposta: vai a resposta sem fontes (web ou modelo)
  let achados: Awaited<ReturnType<typeof retrievePapers>>;
  avisar({ etapa: "buscar" });
  try { achados = await etapa("buscar", () => retrievePapers(plan.queries, { domain: plan.domain, minResults: MIN_RESULTS })); }
  catch (e) { console.warn("[estudos] a busca de artigos falhou, indo sem fontes:", e instanceof Error ? e.message : e); return semFontes(); }
  const termos = [...new Set((tema.toLowerCase().match(/[a-zà-ú0-9]{4,}/gi) || []))];
  const papers = Array.isArray(achados?.papers) ? achados.papers.filter((p) => p && texto(p.id)) : [];
  const relevantes = papers.filter((p) => !termos.length || termos.some((t) => `${p.title ?? ""} ${p.abstract ?? ""}`.toLowerCase().includes(t)));
  const top = artigosPrimeiro(relevantes.length ? relevantes : papers).slice(0, 4);
  if (top.length) avisar({ etapa: "ler", artigos: top.length });
  // um artigo que não abre não derruba os outros: fica sem texto e sai da síntese
  const comTexto = (await mapLimit(top, 4, (p) => resolveFullText(p).catch((e) => {
    console.warn("[estudos] texto do artigo não abriu:", e instanceof Error ? e.message : e);
    return p;
  }))).filter((p) => p.retrievedText);
  if (!comTexto.length) return semFontes();
  // 1º a resposta COM fontes, com o JSON da IA limpo (limparSintese). PLANO B: se mesmo assim quebrar, ou se não
  // sobrar nada para mostrar, o aluno recebe a resposta sem fontes — nunca o erro nem um board sem resposta.
  try {
    avisar({ etapa: "escrever" });
    const sintese = limparSintese(await synthesize(tema, comTexto));
    const { verifyQuote } = await import("@/lib/scholar/verify");
    const raw = { ...sintese, evidence: atribuirFontes(sintese.evidence, comTexto, verifyQuote as Verificar) };
    // a montagem das referências faz authors.join: artigo sem a lista de autores não pode derrubar a resposta
    const conferir = comTexto.map((p) => (Array.isArray(p.authors) ? p : { ...p, authors: [] }));
    const r = assembleResults(tema, conferir, raw as Parameters<typeof assembleResults>[2]);
    const verificadas = new Set(r.evidence.map((e) => `${e.paperId}|${e.quote}`));
    const resposta: RespostaCerteira = {
      confirmadas: r.evidence.filter((e) => e.verified).map((e) => ({ claim: e.claim, quote: e.quote, paperId: e.paperId })),
      derrubadas: raw.evidence.filter((e) => !verificadas.has(`${e.paperId}|${e.quote}`)).map((e) => ({ claim: e.claim, quote: e.quote, paperId: e.paperId })),
      lacunas: raw.gaps.rqCards.slice(0, 3),
      artigos: comTexto.map((p) => ({ id: p.id, title: texto(p.title) || "Artigo sem título", year: p.year, doi: p.doi, url: p.url })),
    };
    // nenhuma citação conferida, mas a IA escreveu a partir dos artigos: a resposta vai com os artigos LIDOS (de onde
    // veio), marcada como não conferida — o aluno não fica perdido e nenhuma fonte é inventada
    const curta = respostaCurta(raw.answer);
    if (curta && resposta.confirmadas.length) resposta.resumo = curta;
    if (!resposta.confirmadas.length && raw.answer) resposta.leitura = { texto: raw.answer, artigos: resposta.artigos };
    if (resposta.confirmadas.length || resposta.derrubadas.length || resposta.lacunas.length || resposta.leitura) return resposta;
    console.warn("[estudos] a síntese não trouxe nada para mostrar, indo sem fontes");
  } catch (e) {
    console.warn("[estudos] escrever a resposta falhou, indo sem fontes:", e instanceof Error ? e.message : e);
  }
  return semFontes();
}
