/**
 * lib/agent/graficosDoTurno.ts — QUAIS gráficos cabem neste turno, e com que números (G3 de
 * docs/PLANO_RESPOSTA_GRAFICA.md). PURO.
 *
 * O pedido do dono tinha duas metades difíceis de conciliar: gráfico "apenas onde coubesse", e
 * gráfico **inclusive em tema pouco explorado**. A saída não é afrouxar o lastro — é notar que a
 * plataforma JÁ APURA números que ninguém desenha:
 *
 *  | gráfico                     | de onde vem o número                          | inventável? |
 *  | papers por ano              | resultado do `literature_search`               | não |
 *  | cobertura por documento     | o agrupamento da F4 (`agruparPorDocumento`)    | não |
 *
 * E "papers por ano" é justamente o gráfico que faz um tema pouco explorado PARECER pouco
 * explorado — que é a informação honesta e útil, não um enfeite.
 *
 * ONDE CABE é regra determinística, não opinião do modelo: cada construtor tem um mínimo de dados
 * abaixo do qual devolve `null`. Dois papers não são uma série temporal; um documento não é
 * cobertura comparada.
 */
import { pontosValidos, svgDoGrafico, type Grafico, type PontoGrafico } from "@/lib/agent/grafico";
import { pedeGraficoDeDados } from "@/lib/agent/matematica";
import { perguntaDeCapacidade } from "@/lib/agent/perguntaDeCapacidade";

const DESLIGADO = /^(0|off|false|nao|não|no)$/i;

/**
 * LIGADO POR PADRÃO, como o resto do harness (decisão do dono, 2026-11-03); `HARNESS_GRAFICO=0` é o
 * kill-switch. Não custa chamada de modelo: os números já estão no turno e o desenho é código.
 */
export function graficoLigado(env: Record<string, string | undefined> = process.env): boolean {
  return !DESLIGADO.test(env.HARNESS_GRAFICO?.trim() ?? "");
}

/** O gráfico pronto pra resposta: o desenho + o recibo + o texto alternativo. */
export type GraficoNaResposta = {
  titulo: string;
  /** de onde vem o número (aparece embaixo do gráfico) */
  fonte: string;
  /** o SVG inteiro, já desenhado pelo servidor */
  svg: string;
  /** a série em texto — leitor de tela, e a legenda da figura quando isto virar documento */
  alt: string;
  /**
   * D5 · os PONTOS, pra quem precisa do número e não do desenho (o quadro do documento). Antes eu
   * devolvia só o SVG e o consumidor parseava o `<desc>` de volta pra recuperar a série — frágil e
   * desnecessário: quem monta o gráfico já tem os dados na mão.
   */
  pontos: readonly PontoGrafico[];
};

/** Mínimos pra uma série de ANO valer: menos que isso é frase, não gráfico. */
export const MIN_PAPERS = 4, MIN_ANOS = 3;

/** Mínimo de documentos pra "cobertura por documento" significar comparação. */
export const MIN_DOCS = 2;

/** Teto de gráficos por resposta. Mais de um já é muito numa bolha de chat. */
export const MAX_GRAFICOS = 2;

const pronto = (g: Grafico): GraficoNaResposta | null => {
  const svg = svgDoGrafico(g);
  if (!svg) return null;
  return { titulo: g.titulo, fonte: g.fonte, svg, alt: `${g.titulo} — ${g.fonte}`, pontos: pontosValidos(g.pontos) };
};

/**
 * PAPERS POR ANO, da busca de literatura. O número é a contagem de papers que a busca devolveu
 * naquele ano: apurado aqui, nunca digitado pelo modelo.
 *
 * Os anos SEM paper entram com zero dentro do intervalo observado, de propósito: um eixo de ano com
 * buracos escondidos sugere uma produção contínua que não existe. É o furo da série temporal que
 * mais engana, e é o que faz um tema pouco explorado parecer movimentado.
 */
export function graficoPapersPorAno(
  fontes: readonly { year?: number }[],
  rotulo = "Papers por ano",
): GraficoNaResposta | null {
  const anos = fontes
    .map((f) => Number(f?.year))
    .filter((y) => Number.isInteger(y) && y >= 1500 && y <= new Date().getFullYear() + 1);
  if (anos.length < MIN_PAPERS) return null;
  const conta = new Map<number, number>();
  for (const y of anos) conta.set(y, (conta.get(y) ?? 0) + 1);
  if (conta.size < MIN_ANOS) return null;
  const ini = Math.min(...conta.keys()), fim = Math.max(...conta.keys());
  const serie: { label: string; valor: number }[] = [];
  for (let y = ini; y <= fim; y++) serie.push({ label: String(y), valor: conta.get(y) ?? 0 });
  // intervalo longo: fica com os anos MAIS RECENTES (é o que responde "isto está vivo?")
  const pontos = serie.length > 12 ? serie.slice(-12) : serie;
  return pronto({
    forma: "barras",
    titulo: rotulo,
    fonte: `contagem dos ${anos.length} papers que a busca de literatura devolveu`,
    pontos,
  });
}

/**
 * COBERTURA POR DOCUMENTO: quantos trechos de cada documento da base entraram na resposta. O número
 * é o tamanho da lista que a busca devolveu — recibo puro.
 */
export function graficoCoberturaPorDocumento(
  docs: readonly { titulo: string; trechos: readonly unknown[] }[],
): GraficoNaResposta | null {
  const pontos = docs
    .filter((d) => d && String(d.titulo ?? "").trim() && Array.isArray(d.trechos) && d.trechos.length > 0)
    .map((d) => ({ label: String(d.titulo).trim(), valor: d.trechos.length }));
  if (pontos.length < MIN_DOCS) return null;
  // #749: todos com o MESMO número (no ar: 10 questões, todas com 1 trecho) não comparam nada — só ocupam a bolha
  if (pontos.every((p) => p.valor === pontos[0]!.valor)) return null;
  return pronto({
    forma: "faixas",
    titulo: "Trechos usados por documento",
    fonte: "contagem dos trechos que a busca na sua base devolveu",
    pontos,
    unidade: " trechos",
  });
}

/**
 * ONDE "PAPERS POR ANO" CABE. O número sempre teve recibo; o que faltava era a PERGUNTA.
 *
 * A série entrava em TODO turno em que a busca de literatura devolvesse 4 papers em 3 anos — e a
 * busca roda em toda explicação de conceito. Resultado, visto pelo dono: o aluno pergunta como
 * funciona o coração e recebe, embaixo da resposta, um gráfico de barras chamado "Papers por ano",
 * sobre nada que ele perguntou. Gráfico honesto no lugar errado é ruído.
 *
 * Ele cabe quando o turno é SOBRE a literatura: o aluno foi buscar fontes, está escrevendo um
 * trabalho, ou perguntou pelo panorama do tema (estado da arte, tendência, quanto se publica,
 * lacuna). Fora disso não sai — e isso é o caso comum.
 */
// #873 PR 4: "criar_trabalho" saiu. No teste de 24/11 o gráfico apareceu embaixo da PETIÇÃO e do artigo sobre a Lei do
// Inquilinato: a peça não tem nada a ver com contagem de papers, e o artigo já leva o quadro DENTRO do documento
// (lib/tcc/gerar) — na bolha ele ficava repetido e fora de lugar. Quem pede o panorama continua recebendo.
const INTENCOES_DE_LITERATURA: ReadonlySet<string> = new Set(["pesquisar_fontes"]);
const PANORAMA_RE =
  /\b(estado da arte|revisao (?:de|da|sistematica|bibliografica) ?(?:literatura)?|panorama|tendencias?|producao cientifica|bibliometri\w*|levantamento bibliografico|lacunas?|pouco (?:explorad|estudad|pesquisad)\w*|quant[oa]s (?:artigos|papers|estudos|trabalhos|publicacoes|pesquisas)|(?:artigos|papers|estudos|publicacoes|pesquisas?) (?:por ano|ao longo|nos ultimos|recentes)|evolucao (?:da|das) (?:pesquisas?|publicacoes|literatura)|o que (?:a literatura|a ciencia|os estudos) (?:diz|dizem))/;
const semAcento = (s: string) => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/**
 * 07/12 · O TEMA. Na conversa do dono, "e buscar na internet?" (pergunta sobre a Aura, mal roteada como
 * `pesquisar_fontes`) ganhou "Papers por ano — e buscar na internet": a intenção bastava, e o pedido não tinha
 * assunto nenhum do que contar papers. Agora, com o pedido na mão, sobra pelo menos UMA palavra de assunto depois de
 * tirar o vocabulário do próprio pedido (verbos de busca, "fontes/artigos/papers", o meio "internet/web") e as
 * palavras gramaticais. Sem pedido (chamada antiga, sem objetivo) vale a intenção, como antes.
 */
const VAZIAS = new Set((
  "a o as os um uma uns umas de do da dos das em no na nos nas por pelo pela pelos pelas pra para pro com sem e ou " +
  "que qual quais quanto quantos quantas como onde quando me mim te voce vc eu nos se isso isto esse essa aqui ai la " +
  "mais muito pouco algum alguma alguns algumas sobre acerca respeito tema assunto coisa coisas " +
  "busca buscar busque buscando pesquisa pesquisar pesquise procura procurar procure acha achar ache encontra encontrar " +
  "passa passar passe manda mandar mande indica indicar indique traz trazer traga quero queria preciso gostaria " +
  "consegue pode poderia da tem ter fazer faz faca " +
  // genéricas que sobram num pedido sem assunto ("busca papers atuais", "artigos do último ano") — revisão do PR #932
  "ano anos atual atuais recente recentes novo novos nova novas ultimo ultimos ultima ultimas melhor melhores bom bons " +
  "boa boas principal principais importante importantes geral confiavel confiaveis cientifico cientificos " +
  "fonte fontes referencia referencias bibliografia artigo artigos paper papers estudo estudos trabalhos publicacoes " +
  "literatura cientifico cientificos cientifica cientificas academico academicos recente recentes confiavel confiaveis " +
  "internet web online google site sites net"
).split(" "));
export function temTema(objetivo: string | undefined): boolean {
  // sigla curta escrita em maiúsculas É assunto ("papers sobre IA", "TI na escola")
  if (/(^|[^A-Za-zÀ-ÿ])[A-Z]{2}([^A-Za-zÀ-ÿ]|$)/.test(objetivo ?? "")) return true;
  const palavras = semAcento(objetivo ?? "").replace(/[^a-z0-9\s-]/g, " ").split(/\s+/).filter(Boolean);
  return palavras.some((p) => p.length > 2 && !VAZIAS.has(p));
}

export function cabePapersPorAno(intent: string | undefined, objetivo: string | undefined): boolean {
  if (objetivo !== undefined && (perguntaDeCapacidade(objetivo) || !temTema(objetivo))) return false;
  if (intent && INTENCOES_DE_LITERATURA.has(intent)) return true;
  return !!objetivo && PANORAMA_RE.test(semAcento(objetivo));
}

/** O tema, curto, para o título dizer DO QUE é a contagem. */
function temaCurto(objetivo: string | undefined): string {
  const t = (objetivo || "").replace(/\s+/g, " ").trim().replace(/[?!.]+$/, "");
  return t.length > 70 ? `${t.slice(0, 67).trimEnd()}…` : t;
}

/**
 * Os gráficos deste turno, na ordem de utilidade. Nada aqui consulta modelo: ou o turno apurou o
 * número, ou não há gráfico.
 */
export function graficosDoTurno(entrada: {
  fontes?: readonly { year?: number }[];
  docsDaBase?: readonly { titulo: string; trechos: readonly unknown[] }[];
  env?: Record<string, string | undefined>;
  /** #749: o pedido do turno — quem pediu um gráfico de OUTRA coisa lia a cobertura como a resposta */
  objetivo?: string;
  /** a intenção do turno: "papers por ano" só sai quando o turno é sobre a literatura (cabePapersPorAno) */
  intent?: string;
}): GraficoNaResposta[] {
  if (!graficoLigado(entrada.env ?? process.env)) return [];
  const out: GraficoNaResposta[] = [];
  const ano = entrada.fontes?.length && cabePapersPorAno(entrada.intent, entrada.objetivo)
    ? graficoPapersPorAno(entrada.fontes)
    : null;
  if (ano) {
    // COM CONTEXTO: o título diz do que é a contagem, e a fonte diz o que ela mede (quanto o tema é
    // pesquisado) — "Papers por ano", sozinho, não dizia papers de quê nem por que estava ali.
    const tema = temaCurto(entrada.objetivo);
    const titulo = tema ? `Papers por ano — ${tema}` : ano.titulo;
    const fonte = `${ano.fonte} para esta pergunta; mostra quanto o tema é pesquisado ao longo do tempo`;
    out.push({ ...ano, titulo, fonte, alt: `${titulo} — ${fonte}` });
  }
  const pediuOutroGrafico = !!entrada.objetivo && pedeGraficoDeDados(entrada.objetivo);
  const cob = entrada.docsDaBase?.length && !pediuOutroGrafico ? graficoCoberturaPorDocumento(entrada.docsDaBase) : null;
  if (cob) out.push(cob);
  return out.slice(0, MAX_GRAFICOS);
}
