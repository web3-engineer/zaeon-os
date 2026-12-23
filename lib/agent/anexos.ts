/**
 * lib/agent/anexos.ts — o arquivo que a pessoa ANEXOU, dentro do harness (F3 de
 * docs/PLANO_HARNESS_AGENTICO.md). PURO (a extração mora em anexos-server.ts).
 *
 * O PROBLEMA (§4.1): `app/api/ai/chat/route.ts` gateia o harness em `!fileData` — com um arquivo
 * anexado o turno cai no streaming legado: sem trajectory, sem tools, sem RAG, sem memória e sem a
 * rede de honestidade da F0. Um documento anexado é o caso ACADÊMICO por excelência, e era o que
 * desligava justamente a camada que serve pra ele. (Com VÁRIOS arquivos o harness já ficava ligado,
 * porque o lote não manda `fileData` — ou seja: 1 arquivo = modo burro, 2 = modo esperto. Invertido.)
 *
 * A ARMADILHA, e por que não basta apagar o `!fileData`: as chamadas do harness vão pelo envelope,
 * que é TEXTO (é o que nos dá Vertex + pool + reserva HF). Deixar o anexo passar sem mais nada faria
 * o harness IGNORAR o arquivo — pior que hoje. Então o texto é extraído ANTES (o mesmo pdf-loader
 * que a rota já usa pro PDF grande) e entra como evidência, por uma tool.
 *
 * E O LIMITE HONESTO: imagem e PDF ESCANEADO não têm texto pra extrair, e só o caminho multimodal
 * os lê. Esses continuam no legado — a troca só acontece quando o harness é melhor, nunca por
 * simetria.
 */

/** Um anexo do turno, já com o texto extraído (atravessa a fila do CHAT_BG como JSON). */
import { normalizar, normalizarComMapa } from "@/lib/trechos/literal";

export type PaginaDoAnexo = { pagina: number; texto: string };
export type BlocoBbox = { page: number; bbox: [number, number, number, number]; text: string };

export type AnexoDoTurno = {
  /** estável dentro do turno (`a1`, `a2`…): é o que o modelo usa pra pedir um específico */
  id: string;
  nome: string;
  tipo: string;
  texto: string;
  paginas?: number;
  /** SHA-256 hex do conteúdo original quando extraído/identificado (chave do cache por hash). */
  hash?: string;
  /** Só a REFERÊNCIA (fila do CHAT_BG): o texto está no cache compartilhado, pelo hash. Ver lib/agent/anexos-fila.ts. */
  noCache?: true;
  /** #499 Parte 4: PDF sem camada de texto legível — lido visualmente via `ver_pagina_anexo`. */
  escaneado?: boolean;
  /** #499 Parte 4: páginas 1-based cujo texto extraído é insuficiente (< 40 chars). */
  paginasSemTexto?: number[];
  /** #499 Parte 5: blocos estruturados com bounding box vindos do pdf-loader (pra destaque ao clicar na citação). */
  blocos?: BlocoBbox[];
  /**
   * #499 Parte 3: texto preservado POR PÁGINA para o documento inteiro (sem corte em 40 páginas),
   * permitindo buscar por assunto/página com `buscar_no_anexo` e citar `p. N` mesmo após a p. 40.
   */
  paginasTexto?: PaginaDoAnexo[];
  /**
   * ONDE CADA PÁGINA COMEÇA no `texto`: pares [deslocamento, página], em ordem (só PDF). É o que deixa a skill de
   * trechos (lib/trechos) dizer "p. 12" de uma passagem do anexo. Ausente = sem paginação conhecida (Word, texto).
   */
  marcasDePagina?: Array<[number, number]>;
  /**
   * #873 PR 3: o arquivo passou do teto e só o começo veio. `total` = caracteres do arquivo inteiro; `ateAPagina` =
   * a última página que coube (quando se sabe). Sem isto a IA respondia como se tivesse lido tudo — e, sem achar no
   * começo, pegava a resposta de OUTRO documento da base.
   */
  cortado?: { total: number; ateAPagina?: number };
};

/**
 * Abaixo disto a extração não deu texto aproveitável (PDF escaneado, só imagem) — e aí o caminho
 * legado multimodal é o ÚNICO que lê o arquivo. 400 caracteres é menos de meia página: é piso de
 * "veio algo", não de qualidade.
 */
export const MIN_CHARS_UTIL = 400;

/** Teto legado para texto corrido sem índice por página. Documentos indexados por página usam `MAX_CHARS_ANEXO_INDEXADO`. */
export const MAX_CHARS_ANEXO = 120_000;

/** #499 Parte 3: teto de segurança para documentos indexados por página (tira o corte de ~40 páginas). */
export const MAX_CHARS_ANEXO_INDEXADO = 2_000_000;

/**
 * Quanto `ler_anexo` devolve por chamada quando o modelo não especifica um teto maior.
 * #499 Parte 3: sobe conforme a janela real do modelo em uso via `tetoDeLeituraDoModelo`.
 */
export const MAX_CHARS_TRECHO = 24_000;

/** Quantos anexos o plano determinístico lê sozinho. Mesmo teto do `MAX_URLS`. */
export const MAX_ANEXOS_NO_PLANO = 3;

/**
 * #499 Parte 3: teto de leitura por chamada ajustado ao contexto real do modelo em uso.
 * Sem modelo informado (ou desconhecido), mantém `MAX_CHARS_TRECHO` (24k) para compatibilidade.
 */
export function tetoDeLeituraDoModelo(modelo?: string | null): number {
  const m = String(modelo ?? "").trim().toLowerCase();
  if (!m) return MAX_CHARS_TRECHO;
  if (/gemini/.test(m)) return 80_000;
  if (/claude/.test(m)) return 60_000;
  if (/gpt-oss|qwen3|llama-?3\.[1-9]|deepseek/.test(m)) return 36_000;
  if (/lfm2|local/.test(m)) return 16_000;
  return MAX_CHARS_TRECHO;
}

/** O anexo tem texto que valha a pena? (o que decide harness × caminho legado) */
export function anexoUtil(a: Pick<AnexoDoTurno, "texto">): boolean {
  return String(a?.texto ?? "").trim().length >= MIN_CHARS_UTIL;
}

/** Corta o texto no teto, sem partir no meio de uma palavra quando der. */
export function cortarTexto(texto: string, max = MAX_CHARS_ANEXO): string {
  const t = String(texto ?? "");
  if (t.length <= max) return t;
  const corte = t.slice(0, max);
  const espaco = corte.lastIndexOf(" ");
  return espaco > max * 0.9 ? corte.slice(0, espaco) : corte;
}

/** Agrupa parágrafos extraídos (com `page`) em páginas ordenadas para busca e leitura por página. */
export function paginasDeParagrafos(
  paragrafos: readonly { page?: number; text?: string }[],
): PaginaDoAnexo[] {
  const porPagina = new Map<number, string[]>();
  for (const p of paragrafos) {
    const pag = Number(p?.page ?? 0) || 0;
    const t = String(p?.text ?? "").trim();
    if (pag < 1 || !t) continue;
    const lista = porPagina.get(pag);
    if (lista) lista.push(t);
    else porPagina.set(pag, [t]);
  }
  return [...porPagina.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([pagina, partes]) => ({ pagina, texto: partes.join("\n\n") }));
}

/** Monta o anexo a partir do texto cru já extraído (sem corte de 40 págs quando há páginas indexadas). */
export function anexoDe(i: {
  id: string;
  nome: string;
  tipo: string;
  texto: string;
  paginas?: number;
  paginasTexto?: PaginaDoAnexo[];
  hash?: string;
  escaneado?: boolean;
  paginasSemTexto?: number[];
  blocos?: BlocoBbox[];
}): AnexoDoTurno {
  const inteiro = String(i.texto ?? "").trim();
  const temIndice = Array.isArray(i.paginasTexto) && i.paginasTexto.length > 0;
  const max = temIndice ? MAX_CHARS_ANEXO_INDEXADO : MAX_CHARS_ANEXO;
  const texto = cortarTexto(inteiro, max);
  const paginasTexto = temIndice
    ? i.paginasTexto!
        .filter((p) => Number(p?.pagina) >= 1 && String(p?.texto ?? "").trim().length > 0)
        .map((p) => ({ pagina: Math.floor(p.pagina), texto: String(p.texto).trim() }))
    : undefined;
  const blocos = Array.isArray(i.blocos)
    ? i.blocos.filter((b) => Number(b?.page) >= 1 && Array.isArray(b?.bbox) && b.bbox.length === 4 && String(b?.text ?? "").trim().length > 0)
    : undefined;
  return {
    id: i.id,
    nome: String(i.nome ?? "arquivo").slice(0, 160),
    tipo: String(i.tipo ?? ""),
    texto,
    ...(i.paginas ? { paginas: i.paginas } : {}),
    ...(i.hash ? { hash: i.hash } : {}),
    ...(i.escaneado ? { escaneado: true } : {}),
    ...(i.paginasSemTexto?.length ? { paginasSemTexto: [...i.paginasSemTexto] } : {}),
    ...(blocos?.length ? { blocos } : {}),
    ...(paginasTexto?.length ? { paginasTexto } : {}),
    ...(texto.length < inteiro.length ? { cortado: { total: inteiro.length } } : {}),
  };
}

/** a última página que coube no texto cortado (pelas marcas de página), pro aviso dizer "li até a p. N" */
export function ultimaPaginaLida(marcas: readonly [number, number][] | undefined): number | undefined {
  return marcas?.length ? marcas[marcas.length - 1]![1] : undefined;
}

// ───────────────────────────── o inventário (contexto e `listar_anexos`) ─────────────────────────────

const mil = (n: number) => (n >= 1000 ? `${Math.round(n / 1000)} mil` : String(n));

/** Uma linha por anexo: id, nome, tamanho. NUNCA o conteúdo — ele vem pela tool, uma vez só. */
export function inventarioDosAnexos(anexos: readonly AnexoDoTurno[]): string {
  if (!anexos.length) return "";
  return anexos
    .map((a) => `- ${a.id}: "${a.nome}"${a.paginas ? `, ${a.paginas} ${a.paginas === 1 ? "página" : "páginas"}` : ""} (${mil(a.texto.length)} caracteres` +
      (a.cortado ? ` lidos de ${mil(a.cortado.total)}${a.cortado.ateAPagina ? `: só até a página ${a.cortado.ateAPagina}` : ": só o começo"}` : "") + ")")
    .join("\n");
}

/**
 * #873 PR 3 · o aviso de arquivo grande. A IA só tem o começo; sem dizer isso, ela respondia "com confiança" uma coisa
 * que estava depois do corte — e, sem achar no começo, usava um trecho de OUTRO documento. PURO.
 */
export function avisoDeCorte(anexos: readonly AnexoDoTurno[]): string {
  return anexos.filter((a) => a.cortado).map((a) => {
    const ate = a.cortado!.ateAPagina ? `até a página ${a.cortado!.ateAPagina}` : "o começo";
    return `ATENÇÃO: "${a.nome}" é maior que o limite de leitura — você só tem ${ate}` +
      (a.paginas ? ` (de ${a.paginas} páginas)` : "") + ". Se a resposta não estiver nessa parte, diga isso com " +
      `franqueza ("li ${ate}; o resto ainda está sendo preparado na sua base — pergunte de novo em alguns minutos") ` +
      "e NÃO responda como se tivesse lido o arquivo inteiro.";
  }).join("\n");
}

/**
 * #873 PR 3 · NÃO MISTURAR DOCUMENTOS. No teste, a pergunta era sobre o manual anexado, e a Aura respondeu com a
 * palavra-código de OUTRO PDF da base, dizendo que era do manual. A base pode trazer trechos de outros arquivos: eles
 * nunca falam pelo anexo. PURO.
 */
export function regraDeNaoMisturar(anexos: readonly AnexoDoTurno[]): string {
  if (!anexos.length) return "";
  const um = anexos.length === 1;
  return `Pergunta sobre ${um ? "o arquivo" : "os arquivos"} ${anexos.map((a) => `"${a.nome}"`).join(", ")} se responde pelo ` +
    `conteúdo ${um ? "dele" : "deles"}. Trecho da base com OUTRO título é de OUTRO documento: nunca atribua a um anexo ` +
    "algo que veio de outro documento. Se usar um trecho desses, diga de qual documento ele veio " +
    "(\"isso está em outro material seu: …\").";
}

/**
 * #873 PR 4 · APONTAR O OUTRO ARQUIVO. No teste de 25/11, com o manual anexado, a pergunta era sobre o Mandacaru-7
 * (outro PDF guardado). A Aura disse "não está nas páginas lidas, procure no capítulo de orçamento" — certo, mas mandou
 * a pessoa procurar no lugar errado. Com os NOMES dos outros arquivos guardados, ela aponta onde provavelmente está.
 * Só nomes: o conteúdo de um arquivo que não foi lido NUNCA é inventado. PURO.
 */
export const MAX_OUTROS_ARQUIVOS = 30;
export function blocoOutrosArquivos(nomes: readonly string[], anexos: readonly AnexoDoTurno[]): string {
  const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\.(pdf|docx|txt|md)$/i, "").trim();
  const anexados = new Set(anexos.map((a) => norm(a.nome)));
  const vistos = new Set<string>();
  const outros = nomes
    .map((n) => String(n ?? "").trim())
    .filter((n) => n && !anexados.has(norm(n)) && !vistos.has(norm(n)) && vistos.add(norm(n)))
    .slice(0, MAX_OUTROS_ARQUIVOS);
  if (!anexos.length || !outros.length) return "";
  return "OUTROS ARQUIVOS GUARDADOS DO ALUNO (só os nomes; você NÃO leu o conteúdo deles neste turno): " +
    outros.map((n) => `"${n}"`).join(", ") + ". Se a resposta NÃO estiver no arquivo anexado e a pergunta combinar " +
    "com um desses nomes (o nome do projeto, do assunto ou do arquivo), diga isso logo no começo: \"isso não está em " +
    "<anexo>; parece estar no seu outro arquivo <nome> — quer que eu olhe nele?\". Nunca diga o que está dentro " +
    "de um arquivo que você não leu; e não mande a pessoa procurar no anexo uma coisa que é de outro arquivo.";
}

/** Os arquivos que a pessoa mandou e não deu pra ler: a IA diz, em vez de responder como se tivesse lido. PURO. */
export function avisoNaoLidos(nomes: readonly string[]): string {
  if (!nomes.length) return "";
  const um = nomes.length === 1;
  return `ATENÇÃO: não foi possível ler ${um ? "o arquivo" : "os arquivos"} ${nomes.map((n) => `"${n.slice(0, 160)}"`).join(", ")} ` +
    `neste turno. Diga isso com franqueza logo no começo, peça pra pessoa anexar de novo, e NÃO diga o que há ${um ? "nele" : "neles"}.`;
}

/**
 * O bloco que vai no `systemContext`. Diz o que ESTÁ anexado e que o conteúdo chega pela ferramenta —
 * o texto inteiro NÃO entra aqui de propósito: duplicaria 120 mil caracteres no prompt e tiraria a
 * única fonte da verdade do lugar certo (a evidência).
 */
export function blocoDosAnexos(anexos: readonly AnexoDoTurno[]): string {
  if (!anexos.length) return "";
  const grandeOuIndexado = anexos.some((a) => (a.paginasTexto?.length ?? 0) > 1 || a.texto.length > MAX_CHARS_TRECHO);
  return [
    `A pessoa anexou ${anexos.length} ${anexos.length === 1 ? "arquivo" : "arquivos"} a esta conversa:`,
    inventarioDosAnexos(anexos),
    grandeOuIndexado
      ? "O conteúdo chega pelas ferramentas `buscar_no_anexo` (para localizar um assunto ou página no documento inteiro) e `ler_anexo` (para ler um trecho ou página). Se a pergunta for sobre o arquivo e nada vier da leitura, diga isso — não invente o que ele diz."
      : "O conteúdo chega pela ferramenta de leitura do anexo. Se a pergunta for sobre o arquivo e nada vier da leitura, diga isso — não invente o que ele diz.",
    avisoDeCorte(anexos),
    regraDeNaoMisturar(anexos),
  ].filter(Boolean).join("\n");
}

// ───────────────────────────── o recorte (`ler_anexo`) ─────────────────────────────

export type Trecho = {
  texto: string;
  de: number;
  ate: number;
  total: number;
  /** chegou ao fim do documento? (se não, há mais a pedir com `de: ate`) */
  fim: boolean;
  /** página aproximada onde o recorte começa (0 quando desconhecida) */
  paginaInicio?: number;
};

/** Deslocamento aproximado em `a.texto` onde começa a página `pagina` (ou null se desconhecida). */
export function offsetDaPagina(a: AnexoDoTurno, pagina: number): number | null {
  const pag = Math.floor(Number(pagina));
  if (!Number.isFinite(pag) || pag < 1) return null;
  const marca = (a.marcasDePagina ?? []).find(([, p]) => p >= pag);
  if (marca) return marca[0];
  const pgTexto = (a.paginasTexto ?? []).find((p) => p.pagina === pag)?.texto;
  if (pgTexto) {
    const chave = pgTexto.slice(0, 60).trim();
    if (chave) {
      const idx = a.texto.indexOf(chave);
      if (idx >= 0) return idx;
    }
  }
  return null;
}

/**
 * Um pedaço do anexo, a partir de `de` ou de `pagina`. `de` fora da faixa é PRESO na faixa em vez
 * de devolver vazio: modelo erra o número, e um trecho vazio seria lido como "o documento acabou".
 */
export function trechoDoAnexo(
  a: AnexoDoTurno,
  opts: { de?: number; chars?: number; pagina?: number; maxChars?: number } = {},
): Trecho {
  // Leitura direta por página quando o chamador pede `pagina` e o anexo tem índice por página sem offset claro:
  const pagPedida = Number(opts.pagina);
  // o teto do modelo vale pros DOIS lados: o local tem janela menor que o padrão
  const tetoSlice = Math.max(0, Math.floor(Number(opts.maxChars) || 0)) || MAX_CHARS_TRECHO;
  const num = (v: unknown, padrao: number) => (Number.isFinite(Number(v)) ? Math.floor(Number(v)) : padrao);
  const chars = Math.min(Math.max(1, num(opts.chars, tetoSlice)), tetoSlice);

  if (Number.isFinite(pagPedida) && pagPedida >= 1 && a.paginasTexto?.length) {
    const pag = Math.floor(pagPedida);
    const off = offsetDaPagina(a, pag);
    if (off !== null) {
      const total = a.texto.length;
      const de = Math.min(Math.max(0, off), Math.max(0, total - 1));
      const ate = Math.min(total, de + chars);
      const paginaInicio = paginaNoOffset(a.marcasDePagina, de) || pag;
      return { texto: a.texto.slice(de, ate), de, ate, total, fim: ate >= total, ...(paginaInicio > 0 ? { paginaInicio } : {}) };
    }
    // Se a página existe apenas no índice `paginasTexto` (ex.: tabela fora do markdown principal), entrega a janela a partir dela.
    const idxPg = a.paginasTexto.findIndex((p) => p.pagina >= pag);
    if (idxPg >= 0) {
      let buf = "";
      let k = idxPg;
      for (; k < a.paginasTexto.length; k++) {
        const bloco = `[p. ${a.paginasTexto[k]!.pagina}]\n${a.paginasTexto[k]!.texto}`;
        if (buf && buf.length + bloco.length + 2 > chars) break;
        buf = buf ? `${buf}\n\n${bloco}` : bloco;
      }
      const total = a.texto.length;
      // posição aproximada: nunca 0 fora da 1ª página, senão o recorte sairia rotulado de "documento completo"
      const antes = a.paginasTexto.slice(0, idxPg).reduce((s, p) => s + p.texto.length + 2, 0);
      const de = Math.min(Math.max(idxPg > 0 ? 1 : 0, antes), Math.max(0, total - 1));
      const fim = k >= a.paginasTexto.length && buf.length <= chars;
      return { texto: buf.slice(0, chars), de, ate: fim ? total : Math.min(total, de + buf.length), total, fim, paginaInicio: a.paginasTexto[idxPg]!.pagina };
    }
  }

  const total = a.texto.length;
  // `Math.max(0, NaN)` é NaN — número inválido tem de virar o padrão ANTES da conta, senão o NaN
  // atravessa e o `slice` devolve string vazia, que o modelo leria como "o documento acabou".
  const offPorPagina = Number.isFinite(pagPedida) && pagPedida >= 1 ? offsetDaPagina(a, pagPedida) : null;
  const deInicial = offPorPagina !== null ? offPorPagina : num(opts.de, 0);
  const de = Math.min(Math.max(0, deInicial), Math.max(0, total - 1));
  const ate = Math.min(total, de + chars);
  const paginaInicio = paginaNoOffset(a.marcasDePagina, de);
  return {
    texto: a.texto.slice(de, ate),
    de,
    ate,
    total,
    fim: ate >= total,
    ...(paginaInicio > 0 ? { paginaInicio } : {}),
  };
}

/** O `claim` que vira evidência. Diz de que arquivo é e se SOBROU documento — senão o modelo trata
 *  um recorte como o todo e afirma que "o artigo não menciona X" tendo lido um terço dele. */
export function claimDoTrecho(a: AnexoDoTurno, t: Trecho): string {
  const pag = t.paginaInicio && t.paginaInicio > 0 ? ` · a partir da p. ${t.paginaInicio}` : "";
  const faixa = t.de === 0 && t.fim
    ? "documento completo"
    : `caracteres ${t.de}–${t.ate} de ${t.total}${pag}${t.fim ? ", até o fim" : " — HÁ MAIS DEPOIS DISTO"}`;
  return `Anexo ${a.id} "${a.nome}" (${faixa}):\n${t.texto}`;
}

// ───────────────────────────── busca dentro do anexo (`buscar_no_anexo`) ─────────────────────────────

export type ChunkDoAnexo = {
  /** chave única estável dentro da busca: `<anexoId>:<index>` */
  chave: string;
  anexoId: string;
  nome: string;
  pagina: number;
  offset: number;
  texto: string;
};

export type ResultadoBuscaAnexo = ChunkDoAnexo & {
  score: number;
};

const MAX_CHUNK_CHARS = 1_600;
const CHUNK_OVERLAP = 200;

const STOPWORDS_BUSCA = new Set([
  "a", "o", "as", "os", "de", "da", "do", "das", "dos", "em", "no", "na", "nos", "nas", "um", "uma",
  "uns", "umas", "e", "ou", "para", "pra", "por", "com", "sem", "que", "qual", "quais", "como", "onde",
  "quando", "quanto", "sobre", "entre", "ate", "isso", "isto", "este", "esta", "esse", "essa", "ele",
  "ela", "seu", "sua", "the", "and", "for", "with", "what", "when", "where", "which", "from", "into",
  "pdf", "anexo", "arquivo", "documento", "pagina", "paginas", "pag", "folha",
]);

/** Tokeniza removendo acentos, pontuações e palavras vazias, preservando números e termos técnicos. */
export function tokensDeBusca(texto: string): string[] {
  return normalizar(texto)
    .split(/[^a-z0-9]+/)
    .filter((t) => (t.length >= 2 || /^\d+$/.test(t)) && !STOPWORDS_BUSCA.has(t));
}

function quebrarEmJanelas(texto: string, maxChars = MAX_CHUNK_CHARS, overlap = CHUNK_OVERLAP): Array<{ texto: string; offsetLocal: number }> {
  const limpo = String(texto ?? "").trim();
  if (!limpo) return [];
  if (limpo.length <= maxChars) return [{ texto: limpo, offsetLocal: 0 }];
  const out: Array<{ texto: string; offsetLocal: number }> = [];
  for (let start = 0, prox = 0; start < limpo.length; start = prox) {
    let end = Math.min(limpo.length, start + maxChars);
    if (end < limpo.length) {
      const espaco = limpo.lastIndexOf(" ", end);
      if (espaco > start + maxChars * 0.7) end = espaco;
    }
    const pedaco = limpo.slice(start, end).trim();
    if (pedaco) out.push({ texto: pedaco, offsetLocal: start });
    if (end >= limpo.length) break;
    prox = Math.max(start + 200, end - overlap);   // a partir do corte REAL: passo fixo pulava texto quando o corte recuava
  }
  return out;
}

/** Constrói chunks pesquisáveis com página preservada a partir de um ou mais anexos. */
export function chunksDoAnexo(a: AnexoDoTurno, maxChars = MAX_CHUNK_CHARS): ChunkDoAnexo[] {
  const out: ChunkDoAnexo[] = [];
  let seq = 0;

  if (a.paginasTexto?.length) {
    for (const pg of a.paginasTexto) {
      const baseOff = offsetDaPagina(a, pg.pagina) ?? 0;
      for (const j of quebrarEmJanelas(pg.texto, maxChars)) {
        out.push({
          chave: `${a.id}:${seq++}`,
          anexoId: a.id,
          nome: a.nome,
          pagina: pg.pagina,
          offset: baseOff + j.offsetLocal,
          texto: j.texto,
        });
      }
    }
    return out;
  }

  for (const j of quebrarEmJanelas(a.texto, maxChars)) {
    const pagina = paginaNoOffset(a.marcasDePagina, j.offsetLocal);
    out.push({
      chave: `${a.id}:${seq++}`,
      anexoId: a.id,
      nome: a.nome,
      pagina,
      offset: j.offsetLocal,
      texto: j.texto,
    });
  }
  return out;
}

/** Extrai referências explícitas a números de página na pergunta ("p. 120", "página 6"). */
export function paginasMencionadasNaPergunta(pergunta: string): Set<number> {
  const res = new Set<number>();
  const n = normalizar(pergunta);
  for (const m of n.matchAll(/\b(?:p(?:ag(?:ina)?)?\.?|pg\.?)\s*(\d{1,5})\b/g)) {
    const p = Number(m[1]);
    if (Number.isFinite(p) && p >= 1) res.add(p);
  }
  return res;
}

/**
 * #499 Parte 3: busca dentro do(s) anexo(s) do turno por relevância lexical (BM25 + frase exata +
 * boost por menção explícita a página) combinada opcionalmente a similaridade vetorial. PURO.
 */
export function buscarNoAnexo(
  anexos: readonly AnexoDoTurno[],
  pergunta: string,
  opts: { anexo?: string; topK?: number; scoresVetoriais?: ReadonlyMap<string, number> } = {},
): ResultadoBuscaAnexo[] {
  const ref = String(opts.anexo ?? "").trim();
  const alvos = ref ? [acharAnexo(anexos, ref)].filter((x): x is AnexoDoTurno => Boolean(x)) : [...anexos];
  if (!alvos.length) return [];

  const chunks = alvos.flatMap((a) => chunksDoAnexo(a));
  if (!chunks.length) return [];

  const qNorm = normalizar(pergunta).trim();
  const termos = [...new Set(tokensDeBusca(pergunta))];
  const pagsPedidas = paginasMencionadasNaPergunta(pergunta);
  const topK = Math.min(Math.max(1, Math.floor(Number(opts.topK) || 5)), 8);

  // DF por termo nos chunks do(s) anexo(s) para ponderar termos raros (BM25-lite)
  const normasChunk = chunks.map((c) => {
    const n = normalizar(c.texto);
    const words = n.split(/[^a-z0-9]+/).filter(Boolean);
    const tf = new Map<string, number>();
    for (const w of words) tf.set(w, (tf.get(w) ?? 0) + 1);
    return { n, len: words.length || 1, tf };
  });
  const N = chunks.length;
  const avgLen = normasChunk.reduce((s, x) => s + x.len, 0) / N || 1;
  const idf = new Map<string, number>();
  for (const t of termos) {
    let df = 0;
    for (const nc of normasChunk) if (nc.tf.has(t)) df++;
    idf.set(t, Math.log(1 + (N - df + 0.5) / (df + 0.5)));
  }

  const lexScores = chunks.map((c, idx) => {
    const nc = normasChunk[idx]!;
    let s = 0;
    const k1 = 1.2;
    const b = 0.75;
    for (const t of termos) {
      const f = nc.tf.get(t) ?? 0;
      if (f > 0) {
        const w = idf.get(t) ?? 1;
        s += w * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * nc.len) / avgLen)));
      } else if (t.length >= 4 && nc.n.includes(t)) {
        // Substring flexível (ex.: "fotossintetico" vs "fotossintese")
        s += (idf.get(t) ?? 1) * 0.45;
      }
    }
    if (qNorm.length >= 8 && nc.n.includes(qNorm)) s += 6;
    if (c.pagina > 0 && pagsPedidas.has(c.pagina)) s += 10;
    return s;
  });

  const maxLex = Math.max(0, ...lexScores);
  const temVetores = !!opts.scoresVetoriais && opts.scoresVetoriais.size > 0;

  const ranqueados = chunks
    .map((c, idx) => {
      const lexRaw = lexScores[idx]!;
      const lexNorm = maxLex > 0 ? lexRaw / maxLex : 0;
      const vet = temVetores ? Math.max(0, opts.scoresVetoriais!.get(c.chave) ?? 0) : 0;
      const score = temVetores ? lexNorm * 0.55 + vet * 0.45 : lexRaw;
      return { ...c, score, _ok: lexRaw > 0 || vet > 0 };
    })
    .filter((r) => r._ok)
    .sort((a, b) => b.score - a.score || a.pagina - b.pagina || a.offset - b.offset);

  // Se nenhum termo casou (pergunta vaga sobre documento inteiro), devolve as primeiras páginas como fallback útil.
  if (!ranqueados.length) {
    return chunks.slice(0, topK).map((c) => ({ ...c, score: 0 }));
  }

  // Deduplica evitando devolver vários trechos redundantes da mesma página antes de cobrir páginas diferentes.
  const out: ResultadoBuscaAnexo[] = [];
  const porPagina = new Map<string, number>();
  for (const r of ranqueados) {
    const keyPag = `${r.anexoId}:${r.pagina}`;
    const qtd = porPagina.get(keyPag) ?? 0;
    if (qtd >= 2 && out.length < topK) continue;
    porPagina.set(keyPag, qtd + 1);
    const { _ok: _, ...item } = r;
    out.push(item);
    if (out.length >= topK) break;
  }
  return out;
}

/** Acha o anexo por id ou por nome (o modelo às vezes manda o nome). */
export function acharAnexo(anexos: readonly AnexoDoTurno[], ref: string): AnexoDoTurno | undefined {
  const r = String(ref ?? "").trim().toLowerCase();
  if (!r) return anexos[0];
  return (
    anexos.find((a) => a.id.toLowerCase() === r) ??
    anexos.find((a) => a.nome.toLowerCase() === r) ??
    anexos.find((a) => a.nome.toLowerCase().includes(r))
  );
}

// ───────────────────────────── a flag ─────────────────────────────

const DESLIGADO = /^(0|off|false|nao|não|no)$/i;

/**
 * `HARNESS_ANEXO=1`: PDF anexado com texto aproveitável entra no HARNESS (laço, tools, RAG, memória
 * e a rede da F0). OFF (padrão) = o arquivo segue no caminho legado multimodal, byte a byte o de hoje.
 *
 * Imagem e PDF escaneado seguem no legado COM A FLAG LIGADA — não é limitação da flag, é que só o
 * caminho multimodal os lê.
 */
/**
 * LIGADO POR PADRÃO (decisão do dono, 2026-11-03: "queremos tudo ON"). `HARNESS_ANEXO=0` é o kill-switch.
 * Antes era o inverso — OFF até alguém pôr a Variable. O caminho antigo continua a um `0` de
 * distância, e é runtime: não precisa rebuild, só recriar o web.
 */
export function anexoNoHarnessLigado(env: Record<string, string | undefined> = process.env): boolean {
  return !DESLIGADO.test(env.HARNESS_ANEXO?.trim() ?? "");
}

// ───────────────────────────── paginação (pra citar a página de um trecho do anexo) ─────────────────────────────

/**
 * Os parágrafos do extrator (cada um com a página) → onde cada página começa no texto FINAL do anexo. Procura cada
 * parágrafo pra frente, pelo começo normalizado (o markdown do extrator muda espaço, acento e marcação), e só grava
 * quando a página muda. Parágrafo não achado é pulado: melhor uma página a menos que uma página errada.
 */
export function marcasDePagina(texto: string, paragrafos: readonly { page?: number; text?: string }[]): Array<[number, number]> {
  const { n, mapa } = normalizarComMapa(String(texto ?? ""));
  const out: Array<[number, number]> = [];
  let cursor = 0;
  for (const p of paragrafos) {
    const pag = Number(p?.page ?? 0) || 0;
    const chave = normalizar(String(p?.text ?? "")).slice(0, 40);
    if (pag < 1 || chave.length < 12) continue;
    const i = n.indexOf(chave, cursor);
    if (i < 0) continue;
    cursor = i + 1;
    if (out.length && out[out.length - 1]![1] === pag) continue;
    if (out.length && out[out.length - 1]![1] > pag) continue; // página voltando = achado no lugar errado
    out.push([mapa[i]!, pag]);
  }
  return out;
}

// ───────────────────────────── visão de páginas (#499 Parte 4) ─────────────────────────────

const MIN_CHARS_PAGINA_TEXTO = 40;
const RE_FIGURA_OU_TABELA = /\b(figuras?|gr[aá]ficos?|tabelas?|quadros?|imagens?|fotos?|desenhos?|diagramas?|esquemas?|mapas?|ilustra[cç][oõ]es?|escanead[ao]s?)\b/i;

/** Detecta páginas `1..paginasTotais` sem texto legível suficiente (< 40 caracteres). */
export function paginasSemTextoDe(paginasTotais: number, paginasTexto: readonly PaginaDoAnexo[]): number[] {
  const total = Math.min(500, Math.max(0, Math.floor(Number(paginasTotais) || 0)));
  if (!total) return [];
  const porPag = new Map<number, number>();
  for (const p of paginasTexto) porPag.set(p.pagina, String(p.texto ?? "").trim().length);
  const out: number[] = [];
  for (let p = 1; p <= total; p++) {
    if ((porPag.get(p) ?? 0) < MIN_CHARS_PAGINA_TEXTO) out.push(p);
  }
  return out;
}

/** A pergunta pede inspeção visual de figura, gráfico, tabela ou página escaneada? */
export function perguntaPedeVisaoPagina(pergunta: string): boolean {
  return RE_FIGURA_OU_TABELA.test(normalizar(pergunta));
}

/**
 * Escolhe até `maxPaginas` (1-based) para inspeção visual com VLM:
 *   1. páginas citadas na pergunta (`p. N`);
 *   2. páginas sem texto extraído (`paginasSemTexto`);
 *   3. se perguntou sobre gráfico/figura/tabela, as páginas mais relevantes na busca;
 *   4. fallback: `[1]`.
 */
export function paginasAlvoVisao(a: AnexoDoTurno, pergunta: string, maxPaginas = 3): number[] {
  const cap = Math.min(Math.max(1, Math.floor(maxPaginas)), 5);
  const limitePag = Math.max(a.paginas ?? 0, a.paginasTexto?.length ?? 0, ...(a.paginasSemTexto ?? []), 1);
  const vistas = new Set<number>();
  const add = (p: number) => {
    const n = Math.floor(p);
    if (n >= 1 && n <= limitePag && !vistas.has(n) && vistas.size < cap) vistas.add(n);
  };

  for (const p of paginasMencionadasNaPergunta(pergunta)) add(p);
  if (a.escaneado || perguntaPedeVisaoPagina(pergunta) || !vistas.size) {
    for (const p of a.paginasSemTexto ?? []) add(p);
  }
  if (vistas.size < cap && !a.escaneado && perguntaPedeVisaoPagina(pergunta) && pergunta.trim()) {
    for (const hit of buscarNoAnexo([a], pergunta, { topK: cap })) {
      if (hit.pagina > 0) add(hit.pagina);
    }
  }
  if (!vistas.size) add(1);
  return [...vistas];
}

/** A página de um deslocamento do texto (0 = desconhecida). */
export function paginaNoOffset(marcas: readonly [number, number][] | undefined, deslocamento: number): number {
  let pag = 0;
  for (const [ini, p] of marcas ?? []) {
    if (ini > deslocamento) break;
    pag = p;
  }
  return pag;
}

/**
 * #499 Parte 5: casa uma citação literal verificada com o bloco correspondente do pdf-loader
 * (mesma página + substring ou maior sobreposição de palavras) para destacar o bbox no leitor.
 */
export function acharBboxDoTrecho(
  citacao: string,
  pagina: number,
  blocos?: readonly BlocoBbox[],
): [number, number, number, number] | undefined {
  if (!blocos?.length) return undefined;
  const citNorm = normalizar(citacao).replace(/\s+/g, " ").trim();
  if (citNorm.length < 8) return undefined;
  const candidatos = pagina > 0 ? blocos.filter((b) => b.page === pagina) : [...blocos];
  if (!candidatos.length) return undefined;

  const amostragem = citNorm.slice(0, 48);
  for (const b of candidatos) {
    const bn = normalizar(b.text).replace(/\s+/g, " ").trim();
    if (bn.includes(amostragem) || citNorm.includes(bn.slice(0, 48))) return b.bbox;
  }

  const palavras = new Set(citNorm.split(/\s+/).filter((w) => w.length >= 3));
  if (!palavras.size) return undefined;
  let melhor: BlocoBbox | undefined;
  let melhorTaxa = 0;
  for (const b of candidatos) {
    const bWords = normalizar(b.text).split(/\s+/).filter((w) => w.length >= 3);
    if (!bWords.length) continue;
    let hits = 0;
    for (const w of bWords) if (palavras.has(w)) hits++;
    const taxa = hits / Math.min(palavras.size, bWords.length);
    if (taxa > melhorTaxa) {
      melhorTaxa = taxa;
      melhor = b;
    }
  }
  return melhorTaxa >= 0.4 ? melhor?.bbox : undefined;
}
