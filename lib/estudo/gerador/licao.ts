/**
 * lib/estudo/gerador/licao — o CONTEÚDO de uma lição do estudo gerado (o que a fila `estudo-gerar` faz, uma lição
 * por job): texto, diagrama, quiz de 5 e, no domínio código, um exemplo que roda. Os arquivos entram com chave
 * `ia:<noId>:<tipo>` (dedupe: repetir o job não duplica) e o TEXTO é o último gravado — ele é a marca de "feita".
 * O contador do estudo (`geracao.feitas/falhas`) sobe com $inc atômico (o worker roda 2 jobs ao mesmo tempo).
 */
import type { GenJson } from "@/lib/map/gatekeeper";
import { criarArquivo, type EstudoDb, type EstudoRow } from "@/lib/estudo/server";
import type { NoEstudo } from "@/lib/estudo/tipos";
import { adaptadorDe } from "./adaptadores";
import type { Geracao } from "./criar";
import { ErroGerador, gerarForte } from "./modelo";
import { ehDominio } from "./tipos";

export type ConteudoLicao = {
  texto: string;
  diagrama?: string;
  quiz: { pergunta: string; opcoes: string[]; certa: number }[];
  codigo?: { lang: "tsx" | "python"; fonte: string };
};

export type LicaoDb = Pick<EstudoDb, "estudo" | "estudoArquivo"> & {
  $runCommandRaw(cmd: Record<string, unknown>): Promise<unknown>;
};
type Avisar = (evento: string, dados: object) => Promise<void>;

const MIN_TEXTO = 200, MAX_TEXTO = 20_000, MAX_CODIGO = 12_000, RESUMOS = 6;
const MERMAID = /^(graph|flowchart|sequenceDiagram|classDiagram|stateDiagram(-v2)?|erDiagram|gantt|pie|mindmap|journey|timeline)\b/;
const FASES_COM_CODIGO = new Set(["Prova de conceito", "Produto"]);

const txt = (x: unknown): string => (typeof x === "string" ? x.trim() : "");

export function normalizarConteudo(raw: unknown): ConteudoLicao | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const texto = txt(r.texto).slice(0, MAX_TEXTO);
  if (texto.length < MIN_TEXTO) return null;
  if (!Array.isArray(r.quiz) || r.quiz.length !== 5) return null;
  const quiz: ConteudoLicao["quiz"] = [];
  for (const q of r.quiz as Record<string, unknown>[]) {
    const pergunta = txt(q?.pergunta);
    const opcoes = Array.isArray(q?.opcoes) ? (q.opcoes as unknown[]).map(txt) : [];
    const certa = q?.certa;
    if (!pergunta || opcoes.length < 2 || opcoes.length > 5 || opcoes.some((o) => !o)) return null;
    if (typeof certa !== "number" || !Number.isInteger(certa) || certa < 0 || certa >= opcoes.length) return null;
    quiz.push({ pergunta, opcoes, certa });
  }
  const out: ConteudoLicao = { texto, quiz };
  const diagrama = txt(r.diagrama).replace(/^```(?:mermaid)?\s*\n?/i, "").replace(/\n?```\s*$/, "").trim();
  if (MERMAID.test(diagrama)) out.diagrama = diagrama;
  const c = r.codigo as Record<string, unknown> | undefined;
  const fonte = txt(c?.fonte).slice(0, MAX_CODIGO);
  if (fonte && (c?.lang === "tsx" || c?.lang === "python")) out.codigo = { lang: c.lang, fonte };
  return out;
}

const LETRAS = "abcde";
export function quizEmMarkdown(q: ConteudoLicao["quiz"]): string {
  const perguntas = q.map((x, i) => `${i + 1}. ${x.pergunta}\n${x.opcoes.map((o, j) => `   ${LETRAS[j]}) ${o}`).join("\n")}`).join("\n\n");
  const gabarito = q.map((x, i) => `${i + 1}. ${LETRAS[x.certa]}`).join("\n");
  return `# Quiz\n\n${perguntas}\n\n<details><summary>Gabarito</summary>\n\n${gabarito}\n\n</details>\n`;
}

/** soma 1 em geracao.<campo> (atômico) e, se todas as lições acabaram, fecha o estado em "pronto" */
async function somar(db: LicaoDb, estudoId: string, campo: "feitas" | "falhas", noId?: string): Promise<Geracao | null> {
  const r = (await db.$runCommandRaw({
    findAndModify: "estudos", query: { _id: { $oid: estudoId } },
    // a falha guarda QUAL lição falhou (a sala mostra "Não deu para gerar esta lição.")
    update: { $inc: { [`geracao.${campo}`]: 1 }, ...(campo === "falhas" && noId ? { $addToSet: { "geracao.falharam": noId } } : {}) }, new: true, fields: { geracao: 1 },
  })) as { value?: { geracao?: Geracao } | null } | null;
  const g = r?.value?.geracao ?? null;
  if (g && g.feitas + g.falhas >= g.total && g.estado === "gerando") {
    await db.$runCommandRaw({ update: "estudos", updates: [{ q: { _id: { $oid: estudoId }, "geracao.estado": "gerando" }, u: { $set: { "geracao.estado": "pronto" } } }] });
    g.estado = "pronto";
  }
  return g;
}

async function avisarPadrao(estudoId: string): Promise<Avisar> {
  const { triggerSafe } = await import("@/lib/collab/realtime");
  const { canalDoEstudo } = await import("@/lib/estudo/gente");
  return (evento, dados) => triggerSafe(canalDoEstudo(estudoId), evento, dados);
}

const placar = (g: Geracao) => ({ estado: g.estado, total: g.total, feitas: g.feitas, falhas: g.falhas });

/** a lição falhou de vez (tentativas esgotadas): conta a falha, pra o estudo não ficar "gerando" pra sempre */
export async function contarFalha(db: LicaoDb, estudoId: string, noId: string, avisar?: Avisar): Promise<void> {
  try {
    const g = await somar(db, estudoId, "falhas", noId);
    if (g) await (avisar ?? (await avisarPadrao(estudoId)))("geracao", placar(g));
  } catch (e) { console.warn("[estudo-gerar] não contei a falha:", estudoId, noId, (e as Error)?.message); }
}

const ESQUEMA = 'Responda SOMENTE JSON: {"texto":"a lição em markdown (sem título de 1º nível)","diagrama":"só o código mermaid, ou vazio",' +
  '"quiz":[{"pergunta":"...","opcoes":["...","..."],"certa":0}] (exatamente 5 perguntas, 2 a 5 opções, certa = índice da opção certa)';

export async function gerarLicao(deps: { db: LicaoDb; gen?: GenJson; avisar?: Avisar }, estudoId: string, noId: string): Promise<"feita" | "ja_tinha"> {
  const { db } = deps;
  const chave = (tipo: string) => `ia:${noId}:${tipo}`;
  if (await db.estudoArquivo.findFirst({ where: { estudoId, chave: chave("texto") } })) return "ja_tinha";
  const estudo = await db.estudo.findUnique({ where: { id: estudoId } }) as (EstudoRow & { dominio?: string | null; geracao?: unknown }) | null;
  if (!estudo) throw new Error(`estudo ${estudoId} não existe`);
  const geracao = (estudo.geracao ?? null) as Geracao | null;
  const arvore = (Array.isArray(estudo.arvore) ? estudo.arvore : []) as NoEstudo[];
  const fase = arvore.find((m) => m.filhos.some((l) => l.id === noId));
  const licao = fase?.filhos.find((l) => l.id === noId);
  if (!fase || !licao) throw new Error(`lição ${noId} não está no estudo ${estudoId}`);
  const ad = adaptadorDe(ehDominio(estudo.dominio) ? estudo.dominio : "geral");
  const comCodigo = ad.codigoRoda && FASES_COM_CODIGO.has(fase.titulo);

  // o contexto: a trilha inteira (com os objetivos) e o começo das lições já prontas antes desta
  const objetivos = geracao?.objetivos ?? {};
  const trilha = arvore.map((m) => `## ${m.titulo}\n${m.filhos.map((l) => `- ${l.titulo}${objetivos[l.id] ? `: ${objetivos[l.id]}` : ""}${l.id === noId ? "  ← ESTA LIÇÃO" : ""}`).join("\n")}`).join("\n");
  const ordem = geracao?.ordem ?? arvore.flatMap((m) => m.filhos.map((l) => l.id));
  const antes = new Set(ordem.slice(0, Math.max(0, ordem.indexOf(noId))));
  const prontas = (await db.estudoArquivo.findMany({ where: { estudoId, origem: "ia" } }))
    .filter((a) => a.chave.endsWith(":texto") && antes.has(a.noId))
    .sort((a, b) => ordem.indexOf(a.noId) - ordem.indexOf(b.noId))
    .slice(-RESUMOS);
  const titulos = new Map(arvore.flatMap((m) => m.filhos.map((l) => [l.id, l.titulo] as const)));
  const resumo = prontas.map((a) => `- ${titulos.get(a.noId) ?? ""}: ${String(a.conteudo ?? "").split("\n").find((l) => l.trim()) ?? ""}`).join("\n");

  const system = `${ad.promptLicao}\n${ESQUEMA}${comCodigo ? ',"codigo":{"lang":"tsx ou python","fonte":"um exemplo curto e completo que roda no navegador"}' : ""}}`;
  const user = `Tema do estudo: ${estudo.titulo}\nFase: ${fase.titulo}\nLição: ${licao.titulo}${objetivos[noId] ? ` — ${objetivos[noId]}` : ""}\n\nA trilha inteira:\n${trilha}` +
    (resumo ? `\n\nO começo das lições já prontas:\n${resumo}` : "");
  const gen: GenJson = deps.gen ?? (<T,>(s: string, u: string, o?: { timeoutMs?: number }) => gerarForte<T>(s, u, { timeoutMs: o?.timeoutMs ?? 60_000, userId: estudo.ownerId, fase: "licao" }));
  let c: ConteudoLicao | null = null;
  for (let i = 0; i < 2 && !c; i++) c = normalizarConteudo(await gen<unknown>(system, user, { temperature: 0.5, timeoutMs: 60_000 }));
  if (!c) throw new ErroGerador("formato");

  const base = { estudoId, noId, origem: "ia" as const, autorId: estudo.ownerId };
  const edb = db as unknown as EstudoDb;
  const gravar = async (a: Omit<Parameters<typeof criarArquivo>[1], keyof typeof base>) => {
    const r = await criarArquivo(edb, { ...base, ...a });
    if (!r.ok) throw new Error(`não gravei ${a.chave}: ${r.motivo}`);
    return r;
  };
  if (c.diagrama) await gravar({ nome: "Diagrama.diagrama", tipo: "diagrama", conteudo: "```mermaid\n" + c.diagrama + "\n```", chave: chave("diagrama") });
  await gravar({ nome: "Quiz.md", tipo: "texto", conteudo: quizEmMarkdown(c.quiz), chave: chave("quiz") });
  if (comCodigo && c.codigo) {
    await gravar({ nome: c.codigo.lang === "tsx" ? "Exemplo.tsx" : "exemplo.py", tipo: "codigo", conteudo: c.codigo.fonte, lang: c.codigo.lang, chave: chave("codigo") });
  }
  const t = await gravar({ nome: "Lição.md", tipo: "texto", conteudo: c.texto, chave: chave("texto") });
  if (!t.novo) return "ja_tinha"; // outro worker terminou a mesma lição no meio do caminho: ele já contou

  const avisar = deps.avisar ?? (await avisarPadrao(estudoId));
  const g = await somar(db, estudoId, "feitas");
  await avisar("licao-pronta", { noId });
  if (g) await avisar("geracao", placar(g));
  return "feita";
}
