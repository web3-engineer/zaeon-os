/**
 * lib/agent/toolsAnexo.ts — `listar_anexos` e `ler_anexo` (F3). O arquivo da pessoa deixa de ser
 * um parágrafo colado no prompt e passa a ser algo que o agente CONSULTA.
 *
 * DISPONIBILIDADE POR TURNO — o conceito novo que esta fase precisou. Até aqui toda tool era
 * `registrada` ou `ausente`, decidido por CONFIGURAÇÃO no boot (`abrir_url` depende do Leitor,
 * `baixar_para_base` do Leitor + base). Um anexo não é configuração: ele existe neste turno e não no
 * próximo. Daí `ToolDef.disponivelNoTurno(ctx)`, que o `permit()` consulta — e com ele o cardápio da
 * F0 e o menu da F2 param de anunciar "leio seu anexo" num turno em que não há anexo nenhum.
 *
 * Os anexos viajam no `ToolContext`, que já é o carregador por-turno (é de lá que `memory_search`
 * tira o `userId`).
 */
import {
  MAX_CHARS_TRECHO,
  acharAnexo,
  buscarNoAnexo,
  chunksDoAnexo,
  claimDoTrecho,
  inventarioDosAnexos,
  paginasAlvoVisao,
  tetoDeLeituraDoModelo,
  trechoDoAnexo,
  type AnexoDoTurno,
} from "@/lib/agent/anexos";
import { anexosCache } from "@/lib/agent/anexos-cache";
import { descreverImagem, visaoDisponivel, type VisaoOut } from "@/lib/ai/descreverImagem";
import { renderPaginaPdf, type PaginaRenderizada } from "@/lib/pdf/renderPagina";
import { embedLocalLigado, embedRag, type EmbedRag } from "@/lib/rag/embed";
// SÓ TIPOS do runtime (é ele que importa este módulo pra registrar): um import de valor fecharia ciclo.
import type { ToolDef, ToolResult } from "@/lib/agent/runtime";

const falha = (error: string, code: string): ToolResult => ({ ok: false, error, code, provenance: {} });
const agora = () => new Date().toISOString();

/** Os anexos deste turno (vazio quando não há). */
export function anexosDoCtx(ctx: unknown): AnexoDoTurno[] {
  const a = (ctx as { anexos?: unknown })?.anexos;
  return Array.isArray(a) ? (a as AnexoDoTurno[]).filter((x) => x && typeof x.texto === "string") : [];
}

const temAnexo = (ctx: unknown) => anexosDoCtx(ctx).length > 0;

/**
 * `listar_anexos` — o inventário. Barata e sem argumento: existe pra o modelo saber que há um
 * SEGUNDO arquivo (e o id dele) sem ter de ler os dois inteiros.
 */
export const listarAnexosDef: ToolDef = {
  name: "listar_anexos",
  runtime: "ts",
  risk: "read",
  minPlan: "free",
  disponivelNoTurno: temAnexo,
  schema: {
    name: "listar_anexos",
    description: "Lista os arquivos que a pessoa anexou a esta conversa, com id, nome e tamanho.",
    parameters: { type: "OBJECT" as any, properties: {}, required: [] },
  },
  async run(_args, ctx) {
    const anexos = anexosDoCtx(ctx);
    if (!anexos.length) return falha("nenhum arquivo anexado a esta conversa", "sem_anexo");
    return {
      ok: true,
      findings: [{ claim: `Arquivos anexados:\n${inventarioDosAnexos(anexos)}`, confidence: "alta" }],
      provenance: { toolsUsed: ["listar_anexos"], at: agora() },
    };
  },
};

/**
 * `ler_anexo` — o conteúdo, em recorte. `de` permite continuar de onde parou, e é por isso que o
 * `claim` avisa quando SOBROU documento: sem esse aviso o modelo trata um terço do artigo como o
 * artigo e afirma que "o texto não menciona X".
 */
export const lerAnexoDef: ToolDef = {
  name: "ler_anexo",
  runtime: "ts",
  risk: "read",
  minPlan: "free",
  disponivelNoTurno: temAnexo,
  schema: {
    name: "ler_anexo",
    description: `Lê o texto de um arquivo anexado à conversa (teto padrão ${MAX_CHARS_TRECHO} chars, escalando conforme o modelo). Use "pagina" para ir direto a uma página ou "de" para continuar de onde parou.`,
    parameters: {
      type: "OBJECT" as any,
      properties: {
        anexo: { type: "STRING" as any, description: "o id (a1, a2…) ou o nome do arquivo; vazio = o primeiro" },
        de: { type: "INTEGER" as any, description: "posição em caracteres de onde continuar (0 = começo)" },
        pagina: { type: "INTEGER" as any, description: "página inicial para ler diretamente (ex.: 120)" },
      },
      required: [],
    },
  },
  async run(args, ctx) {
    const anexos = anexosDoCtx(ctx);
    if (!anexos.length) return falha("nenhum arquivo anexado a esta conversa", "sem_anexo");
    const ref = typeof args?.anexo === "string" ? args.anexo : "";
    const a = acharAnexo(anexos, ref);
    // id inventado NÃO cai no primeiro arquivo em silêncio: responder sobre o documento errado é
    // pior que dizer que não achou (o modelo tem o inventário e pode corrigir).
    if (!a) return falha(`não há anexo "${ref}" nesta conversa`, "anexo_desconhecido");
    const de = Number(args?.de);
    const pagina = Number(args?.pagina);
    const maxChars = tetoDeLeituraDoModelo((ctx as { modelo?: string } | undefined)?.modelo);
    const t = trechoDoAnexo(a, {
      de: Number.isFinite(de) ? de : 0,
      ...(Number.isFinite(pagina) && pagina >= 1 ? { pagina } : {}),
      maxChars,
    });
    if (!t.texto.trim()) return falha(`o anexo "${a.nome}" não tem texto nessa posição`, "sem_texto");
    return {
      ok: true,
      findings: [{
        claim: claimDoTrecho(a, t),
        source: { title: a.nome, ...(t.paginaInicio ? { page: t.paginaInicio } : {}) },
        confidence: "alta",
      }],
      provenance: { toolsUsed: ["ler_anexo"], at: agora() },
    };
  },
};

function coseno(a: readonly number[], b: readonly number[]): number {
  let dot = 0, na = 0, nb = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const x = a[i]!, y = b[i]!;
    dot += x * y;
    na += x * x;
    nb += y * y;
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom > 0 ? dot / denom : 0;
}

/**
 * Núcleo testável do `buscar_no_anexo`: busca lexical por página + rerank vetorial opcional quando
 * um embedder local está ativo (ou injetado nos testes), nunca bloqueando se o embedder falhar.
 */
export async function executarBuscaNoAnexo(
  args: Record<string, unknown>,
  ctx: unknown,
  deps: { embed?: EmbedRag } = {},
): Promise<ToolResult> {
  const anexos = anexosDoCtx(ctx);
  if (!anexos.length) return falha("nenhum arquivo anexado a esta conversa", "sem_anexo");
  const pergunta = String(args?.pergunta ?? args?.query ?? "").trim();
  if (!pergunta) return falha("informe o que procurar no anexo", "pergunta_vazia");

  const ref = typeof args?.anexo === "string" ? args.anexo : "";
  if (ref && !acharAnexo(anexos, ref)) {
    return falha(`não há anexo "${ref}" nesta conversa`, "anexo_desconhecido");
  }

  const topK = Number(args?.topK);
  let scoresVetoriais: Map<string, number> | undefined;

  const embedder = deps.embed ?? (embedLocalLigado() ? embedRag : undefined);
  if (embedder) {
    const alvos = ref ? [acharAnexo(anexos, ref)!] : anexos;
    const todosChunks = alvos.flatMap((a) => chunksDoAnexo(a));
    if (todosChunks.length > 1 && todosChunks.length <= 200) {
      try {
        const [vPergunta, vChunks] = await Promise.all([
          embedder([pergunta], "pergunta"),
          embedder(todosChunks.map((c) => c.texto), "documento"),
        ]);
        const qVec = vPergunta[0];
        if (qVec?.length && vChunks.length === todosChunks.length) {
          scoresVetoriais = new Map<string, number>();
          todosChunks.forEach((c, i) => {
            scoresVetoriais!.set(c.chave, coseno(qVec, vChunks[i] ?? []));
          });
        }
      } catch {
        // Fallback silencioso para busca lexical (nunca derruba a tool se embedder falhar).
      }
    }
  }

  const hits = buscarNoAnexo(anexos, pergunta, {
    ...(ref ? { anexo: ref } : {}),
    ...(Number.isFinite(topK) ? { topK } : {}),
    ...(scoresVetoriais ? { scoresVetoriais } : {}),
  });

  if (!hits.length) {
    return falha("nenhum trecho legível encontrado nos anexos", "sem_texto");
  }

  return {
    ok: true,
    findings: hits.map((h) => ({
      claim: `Anexo ${h.anexoId} "${h.nome}"${h.pagina > 0 ? ` (p. ${h.pagina})` : ""}${h.score > 0 ? "" : " — NADA CASOU com a busca; isto é só o começo do documento"}:\n${h.texto}`,
      source: { title: h.nome, ...(h.pagina > 0 ? { page: h.pagina } : {}) },
      confidence: h.score > 0 ? "alta" as const : "baixa" as const,
    })),
    provenance: { toolsUsed: ["buscar_no_anexo"], at: agora() },
  };
}

/**
 * `buscar_no_anexo` (#499 Parte 3) — localiza trechos relevantes com número de página exato
 * em documentos longos (ex.: apostila de 150 páginas), sem ler linearmente só as primeiras páginas.
 */
export const buscarAnexoDef: ToolDef = {
  name: "buscar_no_anexo",
  runtime: "ts",
  risk: "read",
  minPlan: "free",
  disponivelNoTurno: temAnexo,
  schema: {
    name: "buscar_no_anexo",
    description: "Busca trechos específicos por assunto ou número de página dentro do(s) documento(s) anexado(s), retornando o texto com a página exata (p. N).",
    parameters: {
      type: "OBJECT" as any,
      properties: {
        pergunta: { type: "STRING" as any, description: "Assunto, termo ou referência de página (ex.: \"p. 120\" ou \"cláusula de rescisão\")" },
        anexo: { type: "STRING" as any, description: "o id (a1, a2…) ou nome do arquivo; vazio = busca em todos os anexos" },
        topK: { type: "INTEGER" as any, description: "quantidade de trechos a retornar (padrão 5, máx 8)" },
      },
      required: ["pergunta"],
    },
  },
  run: (args, ctx) => executarBuscaNoAnexo(args, ctx),
};

const temPdfParaVer = (ctx: unknown) =>
  visaoDisponivel() && anexosDoCtx(ctx).some((a) => a.tipo === "application/pdf" || a.escaneado || (a.paginas ?? 0) > 0);

/**
 * Núcleo testável do `ver_pagina_anexo`: obtém bytes do PDF pelo hash em cache, renderiza a(s)
 * página(s) alvo como PNG e envia para visão multimodal (HF Vision por padrão, fallback Vertex).
 */
export async function executarVerPaginaAnexo(
  args: Record<string, unknown>,
  ctx: unknown,
  deps: {
    obterPdfBytes?: (hash: string, userId?: string | null) => Promise<Uint8Array | null>;
    renderizar?: (pdfBytes: Uint8Array, pagina: number) => Promise<PaginaRenderizada>;
    descrever?: (img: { mime: string; dataB64: string }, pergunta: string) => Promise<VisaoOut>;
  } = {},
): Promise<ToolResult> {
  const anexos = anexosDoCtx(ctx);
  if (!anexos.length) return falha("nenhum arquivo anexado a esta conversa", "sem_anexo");
  const ref = typeof args?.anexo === "string" ? args.anexo : "";
  const a = acharAnexo(anexos, ref);
  if (!a) return falha(`não há anexo "${ref}" nesta conversa`, "anexo_desconhecido");
  if (!a.hash) return falha(`os bytes de "${a.nome}" não estão em cache para renderizar a página`, "sem_bytes_pdf");

  const userId = (ctx as { userId?: string | null } | undefined)?.userId ?? null;
  const pdfBytes = await (deps.obterPdfBytes ?? ((h, u) => anexosCache.getPdfBytes(h, u)))(a.hash, userId);
  if (!pdfBytes?.length) return falha(`os bytes de "${a.nome}" expiraram do cache — reanexe se precisar ver a página`, "pdf_cache_miss");

  const pergunta = String(args?.pergunta ?? args?.query ?? "").trim()
    || "Transcreva e descreva todo conteúdo visual, gráficos, tabelas e texto legível desta página.";
  const pagExplicita = Number(args?.pagina);
  const paginas = Number.isFinite(pagExplicita) && pagExplicita >= 1
    ? [Math.floor(pagExplicita)]
    : paginasAlvoVisao(a, pergunta, 3);

  const renderFn = deps.renderizar ?? ((b: Uint8Array, p: number) => renderPaginaPdf(b, p));
  const descrFn = deps.descrever ?? ((img: { mime: string; dataB64: string }, q: string) => descreverImagem(img, q));

  const findings: NonNullable<ToolResult["findings"]> = [];
  let ultimoErro = "visao_falhou";
  // juntas, não em fila: três leituras de até 35 s não cabem no prazo da ferramenta
  const lidas = await Promise.all(paginas.map(async (pag) => {
    const ren = await renderFn(pdfBytes, pag);
    if (!ren.ok) return { pag, vis: ren };
    return { pag, vis: await descrFn({ mime: ren.mime, dataB64: ren.dataB64 }, `${pergunta} (Página ${pag} de "${a.nome}")`) };
  }));
  for (const { pag, vis } of lidas) {
    if (!vis.ok) { ultimoErro = vis.erro; continue; }
    findings.push({
      claim: `Anexo ${a.id} "${a.nome}" (leitura visual · p. ${pag}):\n${vis.texto}`,
      source: { title: a.nome, page: pag },
      confidence: "alta",
    });
  }

  if (!findings.length) {
    return falha(`não consegui ler visualmente "${a.nome}": ${ultimoErro}`, "visao_pagina_falhou");
  }
  return {
    ok: true,
    findings,
    provenance: { toolsUsed: ["ver_pagina_anexo"], at: agora() },
  };
}

/**
 * `ver_pagina_anexo` (#499 Parte 4) — renderiza página(s) do PDF em imagem e usa modelo de visão
 * do Hugging Face (ou fallback Vertex) para ler páginas escaneadas, gráficos, figuras e tabelas.
 */
export const verPaginaAnexoDef: ToolDef = {
  name: "ver_pagina_anexo",
  runtime: "ts",
  risk: "read",
  minPlan: "free",
  timeoutMs: 75_000,
  disponivelNoTurno: temPdfParaVer,
  schema: {
    name: "ver_pagina_anexo",
    description: "Renderiza uma ou mais páginas do PDF anexado como imagem e lê visualmente figuras, gráficos, tabelas desenhadas ou páginas escaneadas.",
    parameters: {
      type: "OBJECT" as any,
      properties: {
        anexo: { type: "STRING" as any, description: "o id (a1, a2…) ou nome do PDF; vazio = o primeiro" },
        pagina: { type: "INTEGER" as any, description: "número da página (1-based) a inspecionar; se omitido, escolhe pela pergunta/páginas sem texto" },
        pergunta: { type: "STRING" as any, description: "o que observar na página (ex.: valores do gráfico, texto escaneado, tabela)" },
      },
      required: [],
    },
  },
  run: (args, ctx) => executarVerPaginaAnexo(args, ctx),
};
