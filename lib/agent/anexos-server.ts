/**
 * lib/agent/anexos-server.ts — extrai o TEXTO do anexo pra ele poder entrar no harness (F3).
 * Server-only (fala com o pdf-loader). A parte pura mora em lib/agent/anexos.ts.
 *
 * A rota já faz essa extração pro PDF GRANDE (o ramo `TOO_BIG` de app/api/ai/chat/route.ts, que
 * estoura o limite inline do Gemini). Aqui ela é o caminho normal, e deixei o ramo legado com o
 * código dele de propósito: a promessa da flag é que, desligada, o caminho de hoje vale byte a byte.
 */
import {
  anexoDe,
  anexoUtil,
  marcasDePagina,
  paginasDeParagrafos,
  paginasSemTextoDe,
  ultimaPaginaLida,
  type AnexoDoTurno,
} from "@/lib/agent/anexos";
import { anexosCache, ehHashAnexoValido, hashBytesSha256 } from "@/lib/agent/anexos-cache";
import { visaoDisponivel } from "@/lib/ai/descreverImagem";
import { contarPaginasPdf } from "@/lib/pdf/renderPagina";
import { docxParaMarkdown, ehArquivoDocx } from "@/lib/rag/docx";

type Peça = { mime: string; bytes: Uint8Array };

/** "data:<mime>;base64,XXX" ou base64 cru (o fluxo legado manda PDF sem prefixo). */
export function pecaDoFileData(fileData: string): Peça | null {
  const bruto = String(fileData ?? "");
  if (!bruto) return null;
  const m = /^data:([^;]+);base64,(.*)$/s.exec(bruto);
  const mime = m ? m[1]! : "application/pdf";
  try {
    const b = Buffer.from(m ? m[2]! : bruto, "base64");
    return b.length ? { mime, bytes: new Uint8Array(b) } : null;
  } catch {
    return null;
  }
}

export const ehPdf = (mime: string) => mime === "application/pdf";

/**
 * O texto de um PDF: leitura ESTRUTURADA do pdf-loader (ordem de leitura, títulos, tabelas em
 * markdown) e, sem o serviço, o texto cru do pdf.js. "" quando não deu nada — e aí quem chama manda
 * o turno pro caminho legado, porque PDF escaneado só o multimodal lê.
 */
export async function textoDoPdf(bytes: Uint8Array): Promise<{
  texto: string;
  paginas: number;
  paragrafos: { page?: number; text?: string }[];
  blocos: { page: number; bbox: [number, number, number, number]; text: string }[];
}> {
  // a MESMA skill de leitura da base (lib/pdf/ler): pdf-loader → reserva pdf.js por linha/parágrafo → "" se escaneado
  const { lerPdf } = await import("@/lib/pdf/ler");
  const r = await lerPdf(bytes);
  if (!r.ok) return { texto: "", paginas: 0, paragrafos: [], blocos: [] };
  const blocos = (r.blocks ?? [])
    .filter((b): b is { type: any; page: number; bbox: [number, number, number, number]; text: string } =>
      typeof b?.page === "number" && b.page >= 1 && Array.isArray(b.bbox) && b.bbox.length === 4 && String(b?.text ?? "").trim().length > 0,
    )
    .map((b) => ({ page: b.page, bbox: b.bbox, text: b.text.trim() }));
  return { texto: r.markdown.trim(), paginas: r.paginas || paginasDe(r.paragraphs), paragrafos: r.paragraphs, blocos };
}

/** `page` é opcional no `Paragraph` do pdf.js — daí o `?? 0` em vez de confiar no tipo. */
const paginasDe = (ps?: readonly { page?: number }[]): number =>
  ps?.length ? Math.max(0, ...ps.map((p) => Number(p.page ?? 0) || 0)) : 0;

function aplicarNome(anexos: readonly AnexoDoTurno[], nome?: string): AnexoDoTurno[] {
  const n = typeof nome === "string" && nome.trim() ? nome.trim().slice(0, 160) : null;
  return n ? anexos.map((a) => ({ ...a, nome: n })) : [...anexos];
}

/** #499 Parte 3: recupera um anexo já extraído pelo hash (quando o cliente omite `fileData` após o 1º turno). */
export async function anexosDoCachePorHash(
  hash: string,
  opts: { userId?: string | null; nome?: string; id?: string; cache?: typeof anexosCache } = {},
): Promise<AnexoDoTurno[] | null> {
  if (!ehHashAnexoValido(hash)) return null;
  const cache = opts.cache ?? anexosCache;
  const hit = await cache.get(hash, opts.userId);
  if (!hit?.length) return null;
  const comNome = aplicarNome(hit, opts.nome);
  return opts.id ? comNome.map((a) => ({ ...a, id: opts.id! })) : comNome;
}

/** Teto de arquivos num pedido, e quantos são extraídos ao mesmo tempo (o pdf-loader tem memória contada e faz OCR de no máximo dois documentos juntos). */
export const MAX_ANEXOS_POR_PEDIDO = 10;
const EXTRACOES_JUNTAS = 2;

async function emLotes<T, R>(itens: readonly T[], juntos: number, f: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(itens.length);
  let proximo = 0;
  await Promise.all(Array.from({ length: Math.min(juntos, itens.length) }, async () => {
    for (let i = proximo++; i < itens.length; i = proximo++) out[i] = await f(itens[i]!, i);
  }));
  return out;
}

export type ItemAnexoRequisicao = {
  fileData?: string;
  anexoId?: string;
  anexoNome?: string;
};

/**
 * #499 Parte 6: extrai (ou lê do cache por hash) VÁRIOS arquivos pelo mesmo pipeline completo da
 * Parte 3, atribuindo ids estáveis `a1`, `a2`, `a3`... em ordem. Retorna `cacheMiss: true` se algum
 * `anexoId` sem `fileData` não estiver em cache para que o cliente reenvie em `410`.
 */
export async function resolverAnexosDaRequisicao(
  itens: readonly ItemAnexoRequisicao[],
  opts: OpcoesExtracaoAnexo = {},
): Promise<{ anexos: AnexoDoTurno[]; cacheMiss: boolean; naoLidos: string[] }> {
  const comConteudo = itens.filter((x) => x && (typeof x.fileData === "string" && x.fileData.trim() || typeof x.anexoId === "string" && x.anexoId.trim()));
  if (!comConteudo.length) return { anexos: [], cacheMiss: false, naoLidos: [] };
  const validos = comConteudo.slice(0, MAX_ANEXOS_POR_PEDIDO);
  const nomeDe = (item: ItemAnexoRequisicao, idx: number) =>
    typeof item.anexoNome === "string" && item.anexoNome.trim() ? item.anexoNome.trim() : `documento-${idx + 1}`;

  let cacheMiss = false;
  const extraidos = await emLotes(validos, EXTRACOES_JUNTAS, async (item, idx) => {
      const id = `a${idx + 1}`;
      const nome = nomeDe(item, idx);
      if (typeof item.fileData === "string" && item.fileData.trim()) {
        const res = await anexosDoFileData(item.fileData, nome, opts).catch(() => [] as AnexoDoTurno[]);
        return res.map((a) => ({ ...a, id }));
      }
      if (typeof item.anexoId === "string" && item.anexoId.trim()) {
        const hit = await anexosDoCachePorHash(item.anexoId, { ...opts, nome, id }).catch(() => null);
        if (!hit?.length) {
          cacheMiss = true;
          return [];
        }
        return hit;
      }
      return [];
    });

  // arquivo que não deu pra ler NÃO some calado: quem chama avisa o modelo, senão ele "compara" o que não leu
  const naoLidos = [
    ...validos.filter((_, i) => !extraidos[i]?.length).map((x) => nomeDe(x, validos.indexOf(x))),
    ...comConteudo.slice(MAX_ANEXOS_POR_PEDIDO).map((x, i) => nomeDe(x, MAX_ANEXOS_POR_PEDIDO + i)),
  ];
  const anexos = extraidos
    .flat()
    .map((a, idx) => ({ ...a, id: `a${idx + 1}` }));
  return { anexos, cacheMiss, naoLidos };
}

export type OpcoesExtracaoAnexo = {
  userId?: string | null;
  /** Permite desabilitar cache em testes unitários que exercitam extração direta. */
  semCache?: boolean;
  cache?: typeof anexosCache;
  extrairPdf?: (bytes: Uint8Array) => Promise<{
    texto: string;
    paginas: number;
    paragrafos: { page?: number; text?: string }[];
    blocos?: { page: number; bbox: [number, number, number, number]; text: string }[];
  }>;
  contarPaginas?: (bytes: Uint8Array) => Promise<number>;
  visaoAtiva?: boolean;
};

/**
 * O `fileData` do cliente → os anexos do turno. `[]` significa "o harness NÃO deve pegar este
 * turno": imagem (só o multimodal vê), PDF escaneado (nada a extrair), ou lixo.
 * #499 Parte 3: faz hash SHA-256 dos bytes, consulta cache e guarda páginas completas (sem corte de 40p).
 */
export async function anexosDoFileData(
  fileData: string,
  nome = "documento",
  opts: OpcoesExtracaoAnexo = {},
): Promise<AnexoDoTurno[]> {
  const peca = pecaDoFileData(fileData);
  if (!peca) return [];

  const cache = opts.semCache ? null : (opts.cache ?? anexosCache);
  const hash = hashBytesSha256(peca.bytes);
  if (cache) {
    const cached = await cache.get(hash, opts.userId);
    if (cached?.length) {
      // o texto veio do cache, mas os bytes podem ter saído dele — sem eles `ver_pagina_anexo` não abre a página
      if (ehPdf(peca.mime) && !(await cache.getPdfBytes(hash, opts.userId))) await cache.setPdfBytes(hash, peca.bytes, opts.userId);
      return aplicarNome(cached, nome);
    }
  }

  // O WORD VEM ANTES DO PDF, e a ordem não é estilo — é correção. `pecaDoFileData` assume
  // `application/pdf` quando o cliente manda base64 CRU (sem o prefixo `data:`), que é o que o
  // fluxo legado faz. Com o PDF testado primeiro, um .docx sem prefixo cairia no ramo errado e
  // sairia como "PDF ilegível" em vez de ser lido. `ehArquivoDocx` olha MIME **e** extensão, então
  // o nome do arquivo salva o caso do MIME assumido.
  if (ehArquivoDocx({ name: nome, type: peca.mime })) {
    // 0 páginas de propósito: um .docx não tem paginação até ser renderizado, e inventar um número
    // aqui faria a citação prometer uma página que ninguém pode conferir.
    const { markdown, avisos } = await docxParaMarkdown(peca.bytes).catch(() => ({ markdown: "", avisos: [] as string[] }));
    if (avisos.length) console.info(`[anexos] .docx com ${avisos.length} aviso(s) do conversor`);
    const d = anexoDe({ id: "a1", nome, tipo: peca.mime, texto: markdown, paginas: 0, hash });
    if (!anexoUtil(d)) return [];
    const out = [d];
    if (cache) await cache.set(hash, out, opts.userId);
    return out;
  }

  if (!ehPdf(peca.mime)) return [];   // imagem e companhia: caminho legado
  if (cache) await cache.setPdfBytes(hash, peca.bytes, opts.userId);
  const ler = opts.extrairPdf ?? textoDoPdf;
  const { texto, paginas, paragrafos, blocos } = await ler(peca.bytes).catch(() => ({
    texto: "", paginas: 0, paragrafos: [], blocos: [],
  }));
  const paginasTexto = paginasDeParagrafos(paragrafos);
  const paginasSemTexto = paginas > 0 ? paginasSemTextoDe(paginas, paginasTexto) : [];
  const a = anexoDe({ id: "a1", nome, tipo: peca.mime, texto, paginas, paginasTexto, paginasSemTexto, blocos, hash });
  if (!anexoUtil(a)) {
    const comVisao = opts.visaoAtiva ?? visaoDisponivel();
    if (!comVisao) return [];
    const nPaginas = paginas || await (opts.contarPaginas ?? contarPaginasPdf)(peca.bytes).catch(() => 0);
    if (nPaginas < 1) return [];
    const semTexto = Array.from({ length: Math.min(nPaginas, 50) }, (_, i) => i + 1);
    const escaneado = anexoDe({
      id: "a1",
      nome,
      tipo: peca.mime,
      texto: `[PDF escaneado (${nPaginas} ${nPaginas === 1 ? "página" : "páginas"}) sem texto extraível — use ver_pagina_anexo para ler visualmente]`,
      paginas: nPaginas,
      paginasSemTexto: semTexto,
      escaneado: true,
      hash,
    });
    const outEsc = [escaneado];
    if (cache) await cache.set(hash, outEsc, opts.userId);
    return outEsc;
  }
  // onde cada página começa no texto FINAL (documento inteiro): é o que dá "p. N" ao trecho do anexo (lib/trechos)
  const marcas = marcasDePagina(a.texto, paragrafos);
  // se o texto excedeu até o teto indexado (raro, >2M chars), preserva ateAPagina no aviso
  const ate = a.cortado ? ultimaPaginaLida(marcas) : undefined;
  const comCorte = ate && a.cortado ? { ...a, cortado: { ...a.cortado, ateAPagina: ate } } : a;
  const out = [marcas.length ? { ...comCorte, marcasDePagina: marcas } : comCorte];
  if (cache) await cache.set(hash, out, opts.userId);
  return out;
}
