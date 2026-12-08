/**
 * lib/agent/router.ts — PR02 do runbook (§13.1; encarna §11.2). O ROUTER do harness.
 *
 * classify(objective, ctx) → { intent, mode, academicMode, kind? }:
 *   1 chamada Gemini Flash (JSON forçado, temp 0) + FALLBACK HEURÍSTICO sem rede.
 * Barato por design (§7.4): o classificador NUNCA usa deep-think. Rede/credencial/timeout
 * → cai na heurística determinística (nunca derruba o laço). Tipos: importe de contracts.ts.
 */
import type { AgentContext } from "@/lib/agent/context";
import { pedeAula } from "@/lib/agent/aprender";
import { pedeGraficoMatematico, pedeGraficoDeDados } from "@/lib/agent/matematica";
import { pedeImagem } from "@/lib/agent/pedeImagem";

/** gráfico de função/geometria OU de dados (#749): sai no texto como ```grafico, nunca como imagem gerada */
const pedeGraficoNoTexto = (s: string) => pedeGraficoMatematico(s) || pedeGraficoDeDados(s);
import { pedeLivro } from "@/lib/livros/busca";
import { pedeEstudo } from "@/lib/pedidos/pedidos";
import { pedidosOn } from "@/lib/pedidos/flags";
import { pedePecaJuridica } from "@/lib/documento/pecaJuridica";
import { perguntaDeCapacidade, pedidoConcreto } from "@/lib/agent/perguntaDeCapacidade";
import {
  INTENTS,
  INTENT_IDS,
  isIntentId,
  academicModeForSurface,
  type IntentId,
  type Mode,
  type AcademicMode,
  type WorkKind,
} from "@/lib/agent/contracts";

/** O que o turno sabe dos trabalhos já escritos na conversa (chat único; runChatTurn preenche). */
export type CtxRoteador = AgentContext & { trabalhos?: { total: number; kind?: WorkKind } };

export type RouterResult = {
  intent: IntentId;
  mode: Mode;
  academicMode: AcademicMode;
  kind?: WorkKind;
  /** quem decidiu (gravado no ChatTurn.rota — a revisão noturna precisa saber onde o roteamento errou) */
  via?: "knn" | "modelo" | "heuristica";
};

/**
 * O que fica gravado de cada turno (ChatTurn.rota): a intenção, quem decidiu e o TEXTO que o roteador viu (quando a
 * continuação foi colada na pergunta anterior). Nunca guarda o voto inteiro: só o necessário pra revisar o roteamento.
 */
export type RotaDoTurno = {
  intent: IntentId;
  mode: Mode;
  via?: RouterResult["via"] | "cache";
  /** só quando difere da mensagem (lib/agent/continuacao) */
  textoRoteado?: string;
};

// ───────────────────────────── léxico da heurística (PT) ─────────────────────────────

/** minúsculas sem acento — casa "gerá"/"redação"/"análise" sem depender de diacrítico. */
const norm = (s: string) =>
  (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** verbos de geração ("gere/cria/escreva um…") — palavra inteira p/ não casar substring. */
const GEN_VERB_RE =
  /(^|\s)(gere|gerar|gera|crie|criar|cria|faca|fazer|faz|monte|montar|produza|produzir|escreva|escrever|redija|redigir|elabore|elaborar|desenvolva|desenvolver|quero (?:um|uma)|preciso de (?:um|uma)|write|draft)(\s|$)/;

/** #756 · pedido de imagem → artefato. #764: mora em lib/agent/pedeImagem (o harness e o turno também usam) */
export { pedeImagem };

/** "agora outro sobre Y" / "mais um sobre Z" — com trabalho já escrito na conversa, é pedido de OUTRO trabalho. */
const OUTRO_TRABALHO_RE = /(^|\s)(outr[oa]|mais uma?|uma? nov[oa]|another one|one more)(\s+\w+)?\s+(sobre|acerca|a respeito|on|about)\s+\S/;
const pedeOutroTrabalho = (t: string, ctx: CtxRoteador) => (ctx.trabalhos?.total ?? 0) > 0 && OUTRO_TRABALHO_RE.test(t);

/** saudações / small talk — palavra inteira (evita "coisa"→"oi"). */
const GREETING_RE =
  /(^|\s)(oi|ola|opa|eai|e ai|salve|bom dia|boa tarde|boa noite|obrigad[oa]|valeu|beleza|blz|tudo bem|tchau)(\s|,|!|\?|$)/;

const WORK_NOUNS = ["artigo", "tcc", "monografia", "dissertacao", "tese", "redacao", "ensaio", "relatorio", "paper", "resenha", "trabalho academico"];
const STUDIO_NOUNS = ["mapa mental", "mindmap", "mapa conceitual", "mapa de estudo", "fluxograma", "flashcard", "linha do tempo", "timeline", "podcast", "video", "quiz", "infografico", "slides", "apresentacao", "resumo visual", "guia de estudo", "guia de estudos", "imagem", "figura", "ilustracao", "molecula", "estrutura molecular", "estrutura quimica", "diagrama", "esquema", "desenho", "grafico", "formula estrutural"];
const SOURCE_SIGNALS = ["fontes", "referencias", "bibliografia", "papers", "artigos sobre", "literatura sobre", "estado da arte", "cite fontes"];
const REVISE_SIGNALS = ["revise", "revisar", "revisao", "critique", "avalie meu", "avalie este", "avalie esse", "corrija", "corrigir", "de feedback", "melhore meu"];
const EXPLAIN_SIGNALS = ["explique", "explicar", "explica", "o que e", "o que sao", "como funciona", "por que", "porque", "defina", "definir", "qual a diferenca", "diferenca entre", "me ensine", "me ensina", "quero aprender", "quero entender", "entender melhor", "aprender sobre", "engenharia reversa"];
const DEEP_SIGNALS = /(a fundo|aprofund|detalhad|minucios|exaustiv|bem completo|passo a passo)/;

const has = (t: string, arr: string[]) => arr.some((k) => t.includes(k));
const WORK_KINDS: WorkKind[] = ["estudo", "pesquisa", "artigo", "tcc", "relatorio", "aula", "peca"];

function normalizeKind(k?: string): WorkKind | undefined {
  const n = (k || "").toLowerCase().trim();
  return (WORK_KINDS as string[]).includes(n) ? (n as WorkKind) : undefined;
}

/** infere o WorkKind pelo texto (fallback quando o Flash não devolve `kind`). */
function workKindFrom(t: string): WorkKind | undefined {
  if (/\btcc\b|monografia/.test(t)) return "tcc";
  if (/relatorio/.test(t)) return "relatorio";
  if (/\baula\b/.test(t)) return "aula";
  if (/artigo|paper|dissertacao|tese|ensaio|resenha|redacao/.test(t)) return "artigo";
  if (/pesquisa/.test(t)) return "pesquisa";
  if (/estudo/.test(t)) return "estudo";
  return undefined;
}

/** ≤ 8 palavras = prompt "rápido" (handoff PR02). Vazio não conta. */
export function isQuickPrompt(objective: string): boolean {
  const words = norm(objective).split(/\s+/).filter(Boolean);
  return words.length > 0 && words.length <= 8;
}

/** modo base da intenção; o usuário pode FORÇAR mais fundo (§8) — bump quick→elaborated→research. */
/**
 * O CAMINHO RÁPIDO pra explicação simples (out/2026, "perguntas simples poderiam ser respondidas com mais
 * simplicidade ou até consultadas no nosso dataset"): "o que é mitose?" virava explicar_conceito ELABORATED — plano,
 * 3 buscas (memória, literatura, web), raciocínio e rascunho (~33 s de mediana em prod). Curta (até 12 palavras),
 * sem pedido de profundidade e fora do Modo Pesquisa (que exige fonte), ela vai no QUICK: 1 chamada, com a base da
 * turma (RAG, lib/rag/turno) e a memória no contexto do rascunho — o dataset responde primeiro.
 */
export const MAX_PALAVRAS_SIMPLES = 12;
export function explicacaoSimples(t: string, academicMode: AcademicMode): boolean {
  if (academicMode === "enforced" || DEEP_SIGNALS.test(t) || /engenharia reversa/.test(t)) return false;
  return t.split(/\s+/).filter(Boolean).length <= MAX_PALAVRAS_SIMPLES;
}

function modeFor(intent: IntentId, t: string, academicMode: AcademicMode = "flexible"): Mode {
  const base = INTENTS[intent].mode;
  if (DEEP_SIGNALS.test(t)) {
    if (base === "quick") return "elaborated";
    if (base === "elaborated") return "research";
  }
  if (intent === "explicar_conceito" && explicacaoSimples(t, academicMode)) return "quick";
  return base;
}

/**
 * Classificação SEM rede — fallback determinístico e testável (o gate do PR02).
 * Precedência: criação forte → busca/revisão → geração genérica → explicação → curto → default.
 */
export function classifyHeuristic(objective: string, ctx: CtxRoteador): RouterResult {
  const academicMode = academicModeForSurface(ctx.activeTab);
  const t = norm(objective);
  const genVerb = GEN_VERB_RE.test(t);

  const decide = (intent: IntentId, kind?: WorkKind): RouterResult => ({
    intent,
    mode: modeFor(intent, t, academicMode),
    academicMode,
    kind,
  });

  // -1) 07/12 · pergunta sobre a PRÓPRIA Aura ("você consegue ler documentos?", "e buscar na internet?"): sem coleta,
  //     sem gráfico — o rascunho responde pelo cardápio de capacidades (lib/agent/perguntaDeCapacidade)
  if (perguntaDeCapacidade(objective)) return decide("sobre_a_aura");
  // 0) AULA interativa (Papermorph) — "me dá uma aula sobre X": é artefato, não trabalho escrito
  if (pedeAula(t)) return decide("gerar_artefato");
  // 0.4) achar um LIVRO (PDF/link/onde ler) — antes de "fontes": "me manda o pdf do livro X" não é bibliografia
  if (pedeLivro(objective)) return decide("buscar_livro");
  // 0.45) P2 · PEDIDO DE ESTUDO novo ("quero pedir um estudo sobre X") — só com a ferramenta ligada
  if (pedidosOn() && pedeEstudo(objective)) return decide("pedir_estudo");
  // 0.5) gráfico de FUNÇÃO / figura de geometria — sai no texto como ```grafico, NÃO como imagem gerada
  if (pedeGraficoNoTexto(objective)) return decide("explicar_conceito");
  // 0.6) #756 · pedido de IMAGEM/ilustração → artefato (o pickStudioKind escolhe "image")
  if (pedeImagem(objective)) return decide("gerar_artefato");
  // 0.9) #873 · PEÇA JURÍDICA pronta — "faz uma petição inicial de…", "redija um contrato de…"
  if (pedePecaJuridica(objective)) return decide("criar_trabalho", "peca");
  // 1) trabalho acadêmico completo — "escreva um artigo sobre X"
  if (genVerb && has(t, WORK_NOUNS)) return decide("criar_trabalho", workKindFrom(t) ?? "artigo");
  // 1.1) mais um trabalho na mesma conversa — "agora outro sobre Y" (o tipo é o do último, se o texto não diz)
  if (pedeOutroTrabalho(t, ctx)) return decide("criar_trabalho", workKindFrom(t) ?? ctx.trabalhos?.kind ?? "artigo");
  // 2) artefato de estudo — "crie um mapa mental sobre X"
  if (genVerb && has(t, STUDIO_NOUNS)) return decide("gerar_artefato");
  // 3) fontes / bibliografia
  if (has(t, SOURCE_SIGNALS)) return decide("pesquisar_fontes");
  // 4) revisão / crítica de algo do usuário
  if (has(t, REVISE_SIGNALS)) return decide("revisar");
  // 5) verbo de geração com tema, sem substantivo específico → artefato genérico
  if (genVerb && /(^|\s)(sobre|acerca|a respeito)(\s|$)/.test(t)) return decide("gerar_artefato");
  // 6) explicação de conceito
  if (has(t, EXPLAIN_SIGNALS)) return decide("explicar_conceito");
  // 7) prompt curto → conversa (saudação) | dúvida rápida
  if (isQuickPrompt(objective)) return decide(GREETING_RE.test(t) ? "conversa" : "duvida_rapida");
  // 8) default elaborado
  return decide("explicar_conceito");
}

// ───────────────────────────── caminho principal (Gemini Flash) ─────────────────────────────

/** o que é cada intenção, do jeito que o roteador por modelo lê (a revisão noturna usa o mesmo texto) */
export const INTENCOES_DESCRITAS: readonly string[] = [
  "- conversa: saudação / small talk, sem tarefa.",
  "- sobre_a_aura: pergunta sobre o que a PRÓPRIA Aura consegue fazer ou como usá-la ('você consegue ler PDF?', 'você busca na internet?', 'o que você faz?') — NÃO é pedido de tarefa sobre um tema ('busca na internet sobre X' é tarefa).",
  "- duvida_rapida: pergunta objetiva e curta.",
  "- explicar_conceito: pedir explicação / entendimento de um tema — inclui 'quero aprender/entender X', 'como funciona X' e 'faz engenharia reversa de X'.",
  "- gerar_artefato: pedir artefato de estudo (mapa mental, diagrama, esquema, fluxograma, flashcards, resumo, timeline, podcast, vídeo, quiz, IMAGEM/ilustração/figura — 'faça uma imagem de X' é artefato, não explicação) — e também pedir uma AULA ('me dá uma aula sobre X', 'explica a fundo'),",
  "- criar_trabalho: pedir trabalho acadêmico completo (artigo, TCC, monografia, relatório, redação) — inclusive MAIS UM quando a conversa já tem trabalho ('agora outro sobre Y', 'mais um sobre Z') — OU uma PEÇA JURÍDICA pronta (petição, contestação, recurso, contrato, parecer, procuração, notificação): kind=peca.",
  "- pesquisar_fontes: pedir fontes / referências / bibliografia / papers.",
  "- revisar: pedir revisão / crítica / correção de algo do usuário.",
  "- buscar_livro: pedir um LIVRO específico — achar, link, PDF, baixar, onde ler ('me manda o pdf do livro X').",
];

const SYSTEM = [
  "Você é o ROTEADOR de intenção da Aura (assistente de estudos e pesquisa acadêmica).",
  "Classifique o pedido do usuário em UMA intenção. Responda SOMENTE JSON válido:",
  '{"intent":"<intenção>","kind":"<estudo|pesquisa|artigo|tcc|relatorio|aula|peca|null>"}',
  `intenções válidas: ${INTENT_IDS.join(" | ")}.`,
  ...INTENCOES_DESCRITAS,
  '"kind" só quando intent="criar_trabalho"; senão null.',
].join("\n");

/** a intenção candidata (do modelo ou do kNN) → o resultado, com as regras determinísticas mandando em cima dela */
/**
 * As regras DETERMINÍSTICAS que mandam mais que o palpite do kNN/modelo — ou null quando nenhuma decide. Exportada pra
 * suíte de replay do roteamento (lib/agent/replayRoteamento) conferir no CI, sem rede, que nenhuma regra contradiz um
 * caso confirmado.
 */
export function regraDeterministica(text: string, ctx: CtxRoteador): IntentId | null {
  const nt = norm(text);
  if (perguntaDeCapacidade(text)) return "sobre_a_aura";
  if (pedeAula(nt)) return "gerar_artefato";
  if (pedeLivro(text)) return "buscar_livro";
  if (pedidosOn() && pedeEstudo(text)) return "pedir_estudo";
  if (pedeGraficoNoTexto(text)) return "explicar_conceito";
  if (pedeImagem(text)) return "gerar_artefato";
  if (pedePecaJuridica(text) || pedeOutroTrabalho(nt, ctx)) return "criar_trabalho";
  return null;
}

function resultadoDe(cand: IntentId, text: string, ctx: CtxRoteador, kindDoModelo: unknown): RouterResult {
  // Pedido explícito de aula manda mais que o palpite (que às vezes lê "aula" como trabalho escrito).
  // Gráfico de função/geometria manda mais que o palpite (que lê "gráfico" como artefato de imagem).
  const nt = norm(text);
  // P2: a intenção pedir_estudo só existe com a ferramenta ligada (o kNN/modelo podem votar nela de qualquer jeito)
  if (cand === "pedir_estudo" && !pedidosOn()) cand = "conversa";
  // `sobre_a_aura` com tema ou objeto concreto ("pode abrir esse pdf?", "busca na internet sobre X") é TAREFA: responder
  // pelo cardápio faria a Aura dizer "sim" sem ler o arquivo. Volta pro que a heurística diria.
  if (cand === "sobre_a_aura" && pedidoConcreto(text)) cand = classifyHeuristic(text, ctx).intent;
  // "agora outro sobre Y" com trabalho na conversa manda mais que o palpite (que lê como conversa).
  const outro = pedeOutroTrabalho(nt, ctx);
  // #873: pedido de peça jurídica pronta manda mais que o palpite (o modelo lia "faz uma petição" como explicação)
  const peca = pedePecaJuridica(text);
  // 07/12: pergunta sobre a Aura manda mais que o palpite — o kNN leu "e buscar na internet?" como pesquisar_fontes
  // (vizinho "busca papers recentes…"), e o turno buscou 32 fontes sobre como funciona um buscador. Rede de segurança:
  // o caminho principal agora é a classe `sobre_a_aura` no kNN + o roteamento com a pergunta anterior (continuacao).
  const intent: IntentId = regraDeterministica(text, ctx) ?? cand;
  const kind =
    intent === "criar_trabalho"
      ? peca ? "peca" : normalizeKind(typeof kindDoModelo === "string" ? kindDoModelo : undefined) ?? workKindFrom(nt) ?? (outro ? ctx.trabalhos?.kind : undefined) ?? "artigo"
      : undefined;
  const academicMode = academicModeForSurface(ctx.activeTab);
  return { intent, mode: modeFor(intent, nt, academicMode), academicMode, kind };
}

/** o voto do kNN (só com ROTEADOR_KNN ligado e o índice pronto; o vetor da pergunta é o compartilhado com o RAG/cache) */
async function votoKnn(text: string): Promise<{ modo: "sombra" | "on"; voto: import("./roteadorKnn").VotoKnn; decide: boolean } | null> {
  const k = await import("./roteadorKnn");
  const modo = k.modoKnn();
  if (modo === "off") return null;
  const { embedVertex, embedPerguntaCompartilhado } = await import("@/lib/rag/embed");
  const indice = k.indiceSePronto(embedVertex);
  if (!indice) return null;
  const vetor = await Promise.race([embedPerguntaCompartilhado(text), new Promise<null>((r) => setTimeout(() => r(null), 2500))]);
  if (!vetor) return null;
  const voto = k.votar(vetor, indice);
  return voto ? { modo, voto, decide: k.confiante(voto) } : null;
}

/**
 * classify (§11.2): 1 chamada Flash barata (JSON forçado) com heurística de fallback.
 * `academicMode` vem SEMPRE da sala (§8.8), nunca do modelo.
 */
export async function classify(objective: string, ctx: CtxRoteador): Promise<RouterResult> {
  const fallback = classifyHeuristic(objective, ctx);
  const text = (objective || "").trim();
  if (!text) return { ...fallback, via: "heuristica" };
  // pergunta sobre a Aura: a regra determinística já decide — não espera embedding (até 2,5 s) nem modelo (até 8 s)
  if (fallback.intent === "sobre_a_aura") return { ...fallback, via: "heuristica" };
  // O ROTEADOR POR SIMILARIDADE (lib/agent/roteadorKnn): confiante → decide SEM o modelo; "sombra" → só registra.
  const knn = await votoKnn(text).catch(() => null);
  if (knn?.modo === "on" && knn.decide) {
    console.info(`[roteador-knn] on decidiu knn=${knn.voto.intent} c=${knn.voto.confianca.toFixed(2)} m=${knn.voto.margem.toFixed(2)}`);
    return { ...resultadoDe(knn.voto.intent, text, ctx, undefined), via: "knn" };
  }
  try {
    // import tardio: mantém o router (e o teste da heurística) SEM carregar o Vertex/rede.
    const { geminiJson } = await import("@/lib/scholar/gemini");
    const out = await geminiJson<{ intent?: string; kind?: string }>(
      SYSTEM,
      `Sala="${ctx.activeTab ?? "?"}".${ctx.trabalhos?.total ? ` A conversa já tem ${ctx.trabalhos.total} trabalho(s) escrito(s) (último: ${ctx.trabalhos.kind ?? "artigo"}).` : ""} Pedido:\n${text}`,
      // sem "pensar": é um JSON de uma palavra com prazo de 8 s (o padrão do 3.5-flash pensava ~5 s — lib/llm/pensar)
      { temperature: 0, timeoutMs: 8000, pensar: (await import("@/lib/llm/pensar")).pensarDa("route") },
    );
    const cand = out?.intent;
    // Pedido explícito de aula manda mais que o palpite do modelo (que às vezes lê "aula" como trabalho escrito).
    // Gráfico de função/geometria manda mais que o palpite do modelo (que lê "gráfico" como artefato de imagem).
    const nt = norm(text);
    // "agora outro sobre Y" com trabalho na conversa manda mais que o palpite (o modelo lê como conversa).
    const outro = pedeOutroTrabalho(nt, ctx);
    const r = resultadoDe(isIntentId(cand) ? cand : fallback.intent, text, ctx, out?.kind);
    if (knn?.voto) {
      // só a CONCORDÂNCIA e as intenções (nunca o texto da pergunta) — pra medir em prod (sombra) e a fatia que ainda vai pro modelo (on)
      console.info(`[roteador-knn] ${knn.modo} ${knn.voto.intent === r.intent ? "=" : "≠"} knn=${knn.voto.intent} modelo=${r.intent} decidiria=${knn.decide ? "sim" : "nao"} c=${knn.voto.confianca.toFixed(2)} m=${knn.voto.margem.toFixed(2)}`);
    }
    return { ...r, via: isIntentId(cand) ? "modelo" : "heuristica" };
  } catch {
    return { ...fallback, via: "heuristica" }; // rede/credencial/timeout → heurística (nunca derruba o laço)
  }
}
