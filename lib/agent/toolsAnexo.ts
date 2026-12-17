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
  tetoDeLeituraDoModelo,
  trechoDoAnexo,
  type AnexoDoTurno,
} from "@/lib/agent/anexos";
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
      claim: `Anexo ${h.anexoId} "${h.nome}"${h.pagina > 0 ? ` (p. ${h.pagina})` : ""}:\n${h.texto}`,
      source: { title: h.nome, ...(h.pagina > 0 ? { page: h.pagina } : {}) },
      confidence: "alta" as const,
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
