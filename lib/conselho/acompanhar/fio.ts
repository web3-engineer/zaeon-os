/**
 * lib/conselho/acompanhar/fio.ts — o FIO: a pessoa RESPONDE ao recado do padrinho (§6.E, C8).
 *   WhatsApp: `handleInbound` desvia para `responderNoFio` ANTES do mentor, só se há um fio aberto (≤ 48 h do contato).
 *   DM: o turno do agente da DM já é do padrinho; `blocoDoFioNaDm` só acrescenta o contexto do estudo.
 * Sem fio aberto → `null` (quem chamou segue o fluxo de sempre). O padrinho conversa e usa as ferramentas FECHADAS de
 * ./ferramentas — nunca faz a tarefa da pessoa (L1).
 */
import { achadosDePII } from "../pii";
import { semValor } from "./ciclo";
import { validarArvore } from "@/lib/estudo/arvore";
import { limparMapa, progressoNaArvore } from "@/lib/estudo/progressoAluno";
import { extrairJson, obj, str } from "@/lib/reuniao/json";
import { acompanharOn } from "../flag";
import { registroDe, type NoRow } from "../server";
import type { MemoriaConselho } from "../memoria";
import type { ModeloConselho } from "../orquestrador";
import { validarContato, primeiroNome } from "./contato";
import { ehFerramenta, executarFerramenta, pedeLembrete, pedeSilencio, FERRAMENTAS, type DepsFerramentas, type Ferramenta } from "./ferramentas";
import type { ContatoRow, PadrinhoRow } from "./ciclo";

type Obj = Record<string, any>;
export type FioDb = DepsFerramentas["db"] & {
  conselhoContato: { findMany(a: { where: Obj; orderBy?: Obj }): Promise<ContatoRow[]>; updateMany(a: { where: Obj; data: Obj }): Promise<{ count: number }> };
  conselhoPadrinho: { findMany(a: { where: Obj }): Promise<PadrinhoRow[]>; updateMany(a: { where: Obj; data: Obj }): Promise<{ count: number }> };
  conselhoNo: { findMany(a: { where: Obj; orderBy?: Obj }): Promise<NoRow[]> };
  estudo: { findUnique(a: { where: { id: string } }): Promise<Obj | null> };
  estudoMembro: { findMany(a: { where: Obj }): Promise<Obj[]> };
  estudoTarefa: { findMany(a: { where: Obj }): Promise<Obj[]> };
  user: { findMany(a: { where: { id: { in: string[] } }; select?: Obj }): Promise<Obj[]> };
};
export type DepsFio = Omit<DepsFerramentas, "db" | "memoria"> & {
  db: FioDb; agora: () => number; env?: Record<string, string | undefined>;
  modelo: Pick<ModeloConselho, "texto">; persona: (agentKey: string) => string;
  memoria?: DepsFerramentas["memoria"] & Partial<Pick<MemoriaConselho, "lerParaPadrinho">>;
};
export const RESPOSTA_MAX = 900, BLOCO_MAX = 1400;
export const SEM_RESPOSTA = "Entendi. Me conta um pouco mais do que travou, para eu te dar um passo que caiba no seu tempo?";

/** O fio aberto mais novo da pessoa (opcionalmente só com um padrinho). O aviso ao dono nunca abre fio. */
export async function fioAberto(db: Pick<FioDb, "conselhoContato" | "conselhoPadrinho">, userId: string, agora: number, o: { agentKey?: string; canal?: string } = {}): Promise<ContatoRow | null> {
  const abertos = (await db.conselhoContato.findMany({ where: { userId, fioAbertoAte: { gt: new Date(agora) } }, orderBy: { createdAt: "asc" } }))
    .filter((c) => c.canal !== "dono" && (!o.agentKey || c.agentKey === o.agentKey) && (!o.canal || c.canal === o.canal));
  for (const c of abertos.reverse()) {
    const [p] = await db.conselhoPadrinho.findMany({ where: { estudoId: c.estudoId, userId } });
    if (p && !p.silenciado) return c; // estudo silenciado: o fio não vale mais
  }
  return null;
}

/** "Estudo que você acompanha": o que o padrinho precisa saber para responder. Só dados DESTA pessoa (A6). */
export async function contextoDoFio(d: Pick<DepsFio, "db" | "memoria">, c: ContatoRow): Promise<{ texto: string; outros: string[] }> {
  const estudo = await d.db.estudo.findUnique({ where: { id: c.estudoId } });
  if (!estudo) return { texto: "", outros: [] };
  const [gente, nos, tarefas] = await Promise.all([
    d.db.estudoMembro.findMany({ where: { estudoId: c.estudoId } }).catch(() => [] as Obj[]),
    d.db.conselhoNo.findMany({ where: { estudoId: c.estudoId }, orderBy: { nivel: "asc" } }).catch(() => [] as NoRow[]),
    d.db.estudoTarefa.findMany({ where: { estudoId: c.estudoId } }).catch(() => [] as Obj[]),
  ]);
  const ids = [...new Set([String(estudo.ownerId), ...gente.map((g) => String(g.userId)), c.userId])];
  const users = await d.db.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, progressoEstudos: true } }).catch(() => [] as Obj[]);
  const eu = users.find((u) => u.id === c.userId);
  let licao: string | null = null;
  try { licao = progressoNaArvore(validarArvore(estudo.arvore), limparMapa(eu?.progressoEstudos)[c.estudoId]?.feitas ?? []).atual?.no.titulo ?? null; } catch { /* árvore inválida */ }
  const tarefa = tarefas.find((t) => t.donoId === c.userId && t.estado !== "provada");
  const passo = [...nos].reverse().map((n) => registroDe(n)?.passos.find((p) => p.userId === c.userId)).find(Boolean);
  const memoria = await d.memoria?.lerParaPadrinho?.({ estudoId: c.estudoId, pessoaId: c.userId, padrinhoKey: c.agentKey }).catch(() => "") ?? "";
  const texto = [
    "ESTUDO QUE VOCÊ ACOMPANHA (você é o padrinho desta pessoa neste estudo)",
    `Estudo: ${String(estudo.titulo ?? "").slice(0, 120)}`,
    eu?.name ? `Pessoa: ${primeiroNome(eu.name)}` : "",
    licao ? `Parou na lição: ${licao}` : "", tarefa ? `Tarefa que pegou: ${String(tarefa.titulo ?? "").slice(0, 160)}` : "",
    passo ? `Passo dela no último registro do conselho: ${passo.passo}` : "",
    `Seu último recado para ela: ${c.texto}`,
    memoria,
    "Você orienta; quem faz o trabalho é a pessoa. Não fale de outras pessoas do estudo.",
  ].filter(Boolean).join("\n").slice(0, BLOCO_MAX);
  return { texto, outros: users.filter((u) => u.id !== c.userId && primeiroNome(u.name) !== primeiroNome(eu?.name)).map((u) => String(u.name ?? "")) };
}

export const REGRAS_DO_FIO = [
  "A pessoa respondeu ao seu recado. Responda em 1 a 4 frases, em português do Brasil, na sua voz, sem culpa e sem ameaça.",
  "Você NÃO faz a tarefa por ela: explica, sugere UM passo pequeno, ou anota um lembrete.",
  `Devolva SÓ um JSON: {"resposta": "…", "ferramenta": "${FERRAMENTAS.join(" | ")}", "passo": "…", "travou": "…"}.`,
  'ferramenta: "explicar" (só conversar); "proximo_passo" (preencha "passo": começa por verbo no infinitivo e cabe em um dia); "lembrar" (ela pediu um lembrete com dia ou hora);',
  '"levar_ao_conselho" (travou em algo que muda o rumo do estudo: preencha "travou"); "silenciar" (pediu para parar os recados deste estudo).',
].join("\n");

export type RespostaDoFio = { texto: string; agentKey: string; estudoId: string; ferramenta: Ferramenta };

/** A pessoa respondeu: com fio aberto, o PADRINHO responde. Sem fio (ou flag desligada) → null. */
export async function responderNoFio(d: DepsFio, a: { userId: string; texto: string; agentKey?: string; canal?: string }): Promise<RespostaDoFio | null> {
  if (!acompanharOn(d.env ?? process.env)) return null;
  const agora = d.agora(), mensagem = String(a.texto ?? "").trim();
  if (!mensagem) return null;
  const c = await fioAberto(d.db, a.userId, agora, { agentKey: a.agentKey, canal: a.canal });
  if (!c) return null;
  const alvo = { estudoId: c.estudoId, userId: a.userId, agentKey: c.agentKey, mensagem, agora };
  // respondeu: zera a escada (uma vez) e o que ela disse vai para o Caderno DELA
  const u = await d.db.conselhoContato.updateMany({ where: { id: c.id, OR: semValor("respondidoEm") }, data: { respondidoEm: new Date(agora) } });
  if (u.count) await d.memoria?.anotarContato({ estudoId: c.estudoId, pessoaId: a.userId, padrinhoKey: c.agentKey, texto: mensagem }).catch(() => undefined);
  // pedidos que não dependem do modelo
  if (pedeSilencio(mensagem)) {
    const r = await executarFerramenta(d, alvo, { ferramenta: "silenciar" });
    return { texto: r.fixo!, agentKey: c.agentKey, estudoId: c.estudoId, ferramenta: "silenciar" };
  }
  const cx = await contextoDoFio(d, c);
  let bruto = "";
  try {
    bruto = String(await d.modelo.texto({
      tier: "barato", system: `${d.persona(c.agentKey).trim()}\n\n${cx.texto}\n\n${REGRAS_DO_FIO}`, mensagens: [{ role: "user", text: mensagem.slice(0, 2000) }],
      agentKey: c.agentKey, userId: a.userId, fase: "conselho-fio",
    }) ?? "");
  } catch { /* modelo fora: a resposta fixa */ }
  const j = obj(extrairJson(bruto));
  let resposta = (str(j.resposta, RESPOSTA_MAX) || (bruto.trim().startsWith("{") ? "" : bruto.trim().slice(0, RESPOSTA_MAX)));
  const v = validarContato(resposta, { outros: cx.outros });
  if (!resposta || (!v.ok && v.motivo !== "sem_pergunta" && v.motivo !== "longo")) resposta = SEM_RESPOSTA;
  // silenciar só pelas palavras DELA; o pedido de lembrete dela vale mesmo que o modelo não marque
  const pedida: Ferramenta = pedeLembrete(mensagem) ? "lembrar" : ehFerramenta(j.ferramenta) && j.ferramenta !== "silenciar" ? j.ferramenta : "explicar";
  // o que vai para o Livro (lido pelo conselho) ou volta para ela não pode citar outra pessoa do estudo (A6)
  const limpo = (t: string) => (t && achadosDePII(t, { nomes: cx.outros }).length === 0 ? t : "");
  const r = await executarFerramenta(d, alvo, { ferramenta: pedida, passo: limpo(str(j.passo, 240)), travou: limpo(str(j.travou, 300)) });
  const texto = [r.fixo ?? resposta, r.anexo].filter(Boolean).join("\n\n").slice(0, RESPOSTA_MAX + 300);
  return { texto, agentKey: c.agentKey, estudoId: c.estudoId, ferramenta: r.feita };
}

/** DM com o padrinho: o bloco de contexto do estudo, só com fio aberto com ESSE agente e a flag ligada. Senão, "". */
export async function blocoDoFioNaDm(d: Pick<DepsFio, "db" | "memoria" | "env"> & { agora?: () => number }, a: { userId: string; agentKey: string }): Promise<string> {
  if (!acompanharOn(d.env ?? process.env)) return "";
  const c = await fioAberto(d.db, a.userId, (d.agora ?? Date.now)(), { agentKey: a.agentKey });
  return c ? (await contextoDoFio(d, c)).texto : "";
}
