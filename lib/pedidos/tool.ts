/**
 * lib/pedidos/tool.ts — a ferramenta `pedir_estudo` do agente (P2). Só existe com PEDIDOS_ESTUDO ligada: desligada,
 * o agente nem a tem nem a anuncia (o cardápio de capacidades sai do registry). Escreve no banco (risk "write"); o
 * canal roda em execMode "auto", então não pede aprovação. O CARTÃO do pedido vai pro fim da resposta pelo CÓDIGO
 * (`anexarPedido`, chamado pelo harness como a lista de livros), nunca escrito pelo modelo. O REGISTRO mora em
 * lib/agent/runtime (registrarPedirEstudo), como os outros tools opcionais: daqui só tipos do runtime (sem import circular).
 */
import type { Finding, ToolDef, ToolResult } from "@/lib/agent/runtime";
import type { StructuredAnswer } from "@/lib/agent/contracts";
import { paraCartao, type CartaoPedido } from "./pedidos";
import { nomeDaQuest } from "./quests";
import { criarPedido, type DbPedidos } from "./server";

const falha = (error: string, code: string): ToolResult => ({ ok: false, error, code, provenance: {} });
const achado = (claim: string): Finding => ({ claim, source: { title: "Marketplace · Pedidos" }, confidence: "alta" });

export const pedirEstudoDef: ToolDef = {
  name: "pedir_estudo",
  runtime: "ts",
  risk: "write",
  minPlan: "free",
  timeoutMs: 8000,
  // só num turno de CANAL (Mensagens/Escritório): fora dele (chat principal, outras telas) a ferramenta não existe
  disponivelNoTurno: (ctx) => !!ctx.canalId,
  schema: {
    name: "pedir_estudo",
    description: "Registra um PEDIDO de estudo que ainda não existe no Marketplace, em nome da pessoa. Use quando ela pedir um estudo/pesquisa/material novo sobre um tema. Antes, se o tema estiver vago, pergunte o que ela quer estudar.",
    parameters: {
      type: "OBJECT" as any,
      properties: {
        titulo: { type: "STRING", description: "O tema do estudo em poucas palavras (ex.: \"Solana do zero\")." },
        descricao: { type: "STRING", description: "O que a pessoa quer aprender ou entregar com o estudo." },
        nicho: { type: "STRING", description: "A área (ex.: blockchain, biologia)." },
        tags: { type: "ARRAY", items: { type: "STRING" }, description: "Até 6 palavras-chave." },
      } as any,
      required: ["titulo"],
    },
  },
  async run(args, ctx): Promise<ToolResult> {
    const userId = ctx.userId;
    if (!userId) return falha("Entre na sua conta para pedir um estudo.", "denied");
    const { prisma } = await import("@/src/lib/prisma");
    const r = await criarPedido(prisma as unknown as DbPedidos, { userId, canalId: ctx.canalId ?? null, entrada: args });
    if (!r.ok) return falha(r.erro, r.code === "limite" ? "rate_limited" : "bad_args");
    const autor = await prisma.user.findUnique({ where: { id: r.pedido.autorId }, select: { name: true } }).catch(() => null);
    const pedido = paraCartao(r.pedido, { autor: autor?.name || "Alguém", quest: nomeDaQuest(r.pedido.cursoId) });
    const claim = r.resultado === "criado"
      ? `Pedido registrado: «${pedido.titulo}». Aparece no Marketplace, aba Pedidos.`
      : r.resultado === "juntou"
        ? `Já existia um pedido igual — entrei com o seu apoio (${pedido.apoios} pessoas pedindo).`
        : "Você já pediu esse estudo.";
    return { ok: true, findings: [achado(claim)], pedido, provenance: { at: new Date().toISOString() } };
  },
};

/**
 * JSON que atravessa o filtro da saída do agente (lib/canal/saida limparSaidaAgente): dentro das STRINGS, `:` `<` `>`
 * viram \u003a \u003c \u003e — o filtro não acha "javascript:"/"data:"/tags pra cortar, e o JSON.parse devolve o texto
 * original. (Os `:` separadores ficam fora das aspas e não mudam.)
 */
export const jsonBlindado = (v: unknown) =>
  JSON.stringify(v).replace(/"(?:[^"\\]|\\.)*"/g, (s) => s.replace(/:/g, "\\u003a").replace(/</g, "\\u003c").replace(/>/g, "\\u003e"));

const BLOCO_DO_MODELO = /```pedido-estudo[\s\S]*?(?:```|$)/g;
const semBlocoDoModelo = (t: string) => t.replace(BLOCO_DO_MODELO, "").replace(/\n{3,}/g, "\n\n").trim();

/**
 * O cartão do pedido no fim do `nucleo`, num bloco ```pedido-estudo (o ChatMarkdown desenha o cartão). Roda SEMPRE:
 * um cartão que o MODELO escreveu (imitando o histórico, ou por injeção num grupo) sai — só o do código fica.
 */
export function anexarPedido(a: StructuredAnswer, pedido: CartaoPedido | null): StructuredAnswer {
  const limpo: StructuredAnswer = {
    ...a,
    nucleo: semBlocoDoModelo(a.nucleo ?? ""),
    ...(a.desenvolvimento !== undefined ? { desenvolvimento: semBlocoDoModelo(a.desenvolvimento) } : {}),
  };
  if (!pedido) return limpo;
  const bloco = "```pedido-estudo\n" + jsonBlindado(pedido) + "\n```";
  return { ...limpo, nucleo: [limpo.nucleo, bloco].filter(Boolean).join("\n\n") };
}

/** A diretriz do rascunho no turno de pedido de estudo: o que o SISTEMA fez (ou o motivo de não ter feito). */
export function diretrizPedido(pedido: CartaoPedido | null, erro: string | null): string {
  if (pedido) {
    return `PEDIDO DE ESTUDO: o sistema JÁ registrou o pedido «${pedido.titulo}» e o cartão aparece LOGO ABAIXO do seu texto — não escreva o cartão nem bloco de código. ` +
      "Em 1–2 frases no `nucleo`, confirme e diga que quem completar a trilha do tema pode publicar o estudo com selo.";
  }
  return `PEDIDO DE ESTUDO: o pedido NÃO foi registrado. Motivo: ${erro ?? "não deu pra registrar agora"} ` +
    "Diga isso à pessoa com essas palavras — nunca diga que registrou — e, se o tema estiver vago, pergunte o que ela quer estudar. Não escreva o cartão.";
}
