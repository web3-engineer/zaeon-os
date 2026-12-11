/**
 * lib/conselho/acompanhar/ciclo.ts — o ciclo do acompanhante (§6.E): a cada tick, para cada pessoa de cada estudo com
 * conselho ativo: sinais → ritmo → degrau → orçamento → (job "contato"). A parte CARA (compor e enviar) roda no job.
 *
 * Nada aqui decide regra: as decisões são as funções puras de ritmo/orcamento/padrinho/contato. Este arquivo só lê
 * as fontes que já existem (nada de tabela de eventos), junta e despacha. `seco` não grava nem manda nada.
 */
import { validarArvore } from "@/lib/estudo/arvore";
import { licoesEmOrdem, limparMapa, progressoNaArvore } from "@/lib/estudo/progressoAluno";
import { inQuietHours, normalizeQuiet } from "@/lib/whatsapp/policy";
import type { NoEstudo } from "@/lib/estudo/tipos";
import type { Publicar } from "@/lib/canal/realtime";
import { acompanharOn, acompanharWhatsAppOn } from "../flag";
import { EV_CONSELHO_RECADO, wireRecado } from "../wire";
import { ESPECIALISTAS, type PapelEspecialista } from "../especialistas";
import { membrosDe, registroDe, ehUnico, type ConselhoRow, type MembroGuardado, type NoRow } from "../server";
import type { MemoriaConselho } from "../memoria";
import type { ModeloConselho } from "../orquestrador";
import { canalDoDegrau, limiaresDe, proximoDegrau, ritmoDe, baseDoRitmo, type Canal, type Degrau, type EstadoPessoa, type Ritmo } from "./ritmo";
import { cabeNoOrcamento, diaLocal, orcamentoDe, type ContatoFeito } from "./orcamento";
import { estadoDaPessoa, sinaisDasFontes } from "./sinais";
import { escolherPadrinho } from "./padrinho";
import { chaveDoContato, comporContato, mencaoDeConsequencia, primeiroNome, FIO_MS, type DadosDoContato } from "./contato";

type Obj = Record<string, any>;
const DIA = 24 * 3600_000;
export const JANELA_ATIVIDADE_MS = 30 * DIA;
export const VISTO_A_CADA_MS = 3600_000;

export type PadrinhoRow = { id: string; estudoId: string; userId: string; agentKey: string; silenciado: boolean; vistoEm: Date | null; createdAt: Date };
export type ContatoRow = { id: string; estudoId: string; userId: string; agentKey: string; degrau: number; canal: string; chave: string; texto: string; respondidoEm: Date | null; fioAbertoAte: Date | null; createdAt: Date };
export type JobContato = { tipo: "contato"; estudoId: string; userId: string; degrau: Degrau; chave: string };

/** O padrinho de UMA pessoa e o último recado que ELA recebeu (o aviso ao dono, canal "dono", é de outra pessoa: fica de fora). */
export async function padrinhoDe(
  db: { conselhoPadrinho: { findMany(a: { where: Obj }): Promise<PadrinhoRow[]> }; conselhoContato: { findMany(a: { where: Obj; orderBy?: Obj }): Promise<ContatoRow[]> } },
  estudoId: string, userId: string,
): Promise<{ agentKey: string; silenciado: boolean; ultimoRecado: string | null } | null> {
  const [p] = await db.conselhoPadrinho.findMany({ where: { estudoId, userId } });
  if (!p) return null;
  const contatos = await db.conselhoContato.findMany({ where: { estudoId, userId }, orderBy: { createdAt: "asc" } });
  const meus = contatos.filter((c) => c.canal !== "dono");
  return { agentKey: p.agentKey, silenciado: p.silenciado === true, ultimoRecado: meus.length ? meus[meus.length - 1].texto : null };
}

/** O pedaço do Prisma que o ciclo usa (o teste injeta o banco em memória). */
export type AcompanharDb = {
  estudo: { findUnique(a: { where: { id: string } }): Promise<Obj | null> };
  estudoMembro: { findMany(a: { where: Obj }): Promise<{ userId: string; papel: string; createdAt?: Date }[]> };
  estudoTarefa: { findMany(a: { where: Obj }): Promise<Obj[]> };
  estudoArquivo: { findMany(a: { where: Obj }): Promise<Obj[]> };
  user: { findMany(a: { where: { id: { in: string[] } }; select?: Obj }): Promise<Obj[]> };
  conversation: { findMany(a: { where: Obj; select?: Obj }): Promise<Obj[]> };
  whatsAppLink: { findMany(a: { where: Obj }): Promise<Obj[]> };
  whatsAppMessage: { findMany(a: { where: Obj; select?: Obj }): Promise<Obj[]> };
  conselhoEstudo: { findMany(a: { where: Obj }): Promise<ConselhoRow[]>; findUnique(a: { where: { estudoId: string } }): Promise<ConselhoRow | null> };
  conselhoNo: { findMany(a: { where: Obj; orderBy?: Obj }): Promise<NoRow[]> };
  conselhoPadrinho: {
    findMany(a: { where: Obj }): Promise<PadrinhoRow[]>;
    create(a: { data: Obj }): Promise<PadrinhoRow>;
    updateMany(a: { where: Obj; data: Obj }): Promise<{ count: number }>;
  };
  conselhoContato: {
    findMany(a: { where: Obj; orderBy?: Obj }): Promise<ContatoRow[]>;
    findUnique(a: { where: { chave: string } }): Promise<ContatoRow | null>;
    create(a: { data: Obj }): Promise<ContatoRow>;
    updateMany(a: { where: Obj; data: Obj }): Promise<{ count: number }>;
  };
  canal: { findMany(a: { where: Obj; orderBy?: Obj; take?: number }): Promise<{ id: string }[]> };
  canalMensagem: { findMany(a: { where: Obj; orderBy?: Obj }): Promise<Obj[]> };
};

export type DepsCiclo = {
  db: AcompanharDb;
  agora(): number;
  env?: Record<string, string | undefined>;
  enfileirar(job: JobContato): Promise<unknown>;
  /** quem está na sala agora (presença do canal do estudo); falhou = ninguém */
  online(estudoId: string): Promise<Set<string>>;
  modelo?: Pick<ModeloConselho, "texto">;
  persona(agentKey: string): string;
  nomeDe(agentKey: string): string;
  avatarDe?(agentKey: string): string | null;
  publicar(estudoId: string, evento: string, payload: unknown): Promise<unknown>;
  /** DM pessoa ↔ agente (abrirDmAgente + falarComoAgente) */
  dm(a: { userId: string; agentKey: string; nome: string; avatar: string | null; texto: string }): Promise<unknown>;
  /** C8: o envio pelo WhatsApp (sempre via notifyWhatsApp). Ausente = cai na DM. */
  whatsapp?(a: { userId: string; agentKey: string; texto: string; chave: string; degrau: number }): Promise<{ sent: boolean; reason?: string }>;
  memoria?: MemoriaConselho;
};

export type ResultadoCiclo = {
  ligado: boolean; estudos: number; pessoas: number;
  degraus: Record<1 | 2 | 3 | 4, number>;
  pulados: { orcamento: number; quiet: number; silenciado: number; online: number };
  seco?: { estudoId: string; userId: string; degrau: Degrau; canal: Canal | null; hipotetico: boolean; texto: string }[];
};

const ms = (d: unknown): number | null => { const n = d instanceof Date ? d.getTime() : typeof d === "number" ? d : d ? Date.parse(String(d)) : NaN; return Number.isFinite(n) ? n : null; };
const arvoreDe = (estudo: Obj): NoEstudo[] => { try { return validarArvore(estudo.arvore); } catch { return []; } };
/** 0..3: em que módulo (fase) está a lição */
export function faseDaLicao(arvore: NoEstudo[], licaoId: string | null | undefined): number {
  const i = arvore.findIndex((m) => JSON.stringify(m.filhos ?? []).includes(`"id":"${licaoId}"`));
  return i < 0 ? 0 : Math.min(3, i);
}

/** Adota quem ainda não tem padrinho (idempotente: `@@unique([estudoId, userId])`). Devolve os padrinhos do estudo. */
export async function garantirPadrinhos(db: AcompanharDb, estudoId: string, o: { gravar?: boolean } = {}): Promise<PadrinhoRow[]> {
  const [estudo, c] = await Promise.all([db.estudo.findUnique({ where: { id: estudoId } }), db.conselhoEstudo.findUnique({ where: { estudoId } })]);
  if (!estudo || !c || c.estado !== "ativo") return [];
  const membros = membrosDe(c);
  const [gente, ja, tarefas] = await Promise.all([
    db.estudoMembro.findMany({ where: { estudoId } }), db.conselhoPadrinho.findMany({ where: { estudoId } }),
    db.estudoTarefa.findMany({ where: { estudoId } }).catch(() => [] as Obj[]),
  ]);
  const pessoas = [...new Set([String(estudo.ownerId), ...gente.map((g) => g.userId)])];
  const faltam = pessoas.filter((u) => !ja.some((p) => p.userId === u));
  if (!faltam.length) return ja;
  const users = await db.user.findMany({ where: { id: { in: faltam } }, select: { id: true, progressoEstudos: true } }).catch(() => [] as Obj[]);
  const arvore = arvoreDe(estudo);
  const afilhados: Record<string, number> = {};
  for (const p of ja) afilhados[p.agentKey] = (afilhados[p.agentKey] ?? 0) + 1;
  const out = [...ja];
  for (const userId of faltam) {
    const tarefa = tarefas.find((t) => t.donoId === userId && t.estado !== "provada") ?? tarefas.find((t) => t.donoId === userId) ?? null;
    const feitas = limparMapa(users.find((u) => u.id === userId)?.progressoEstudos)[estudoId]?.feitas ?? [];
    const agentKey = escolherPadrinho({ membros, tarefa, fase: faseDaLicao(arvore, progressoNaArvore(arvore, feitas).atual?.no.id), afilhados });
    if (!agentKey) continue;
    afilhados[agentKey] = (afilhados[agentKey] ?? 0) + 1;
    if (o.gravar === false) { out.push({ id: "", estudoId, userId, agentKey, silenciado: false, vistoEm: null, createdAt: new Date(0) }); continue; }
    try { out.push(await db.conselhoPadrinho.create({ data: { estudoId, userId, agentKey, vistoEm: null } })); }
    catch (e) { if (!ehUnico(e)) throw e; }
  }
  return out;
}

/** Prisma no Mongo: `campo: null` NÃO casa com campo ausente — toda busca por "ainda não tem" passa por aqui. */
export const semValor = (campo: string) => [{ [campo]: null }, { [campo]: { isSet: false } }];

/** "Abriu a sala": grava `vistoEm` no máximo 1× por hora por pessoa por estudo. Sem padrinho ainda, não grava nada. */
export async function marcarVisto(db: Pick<AcompanharDb, "conselhoPadrinho">, estudoId: string, userId: string, agora: number): Promise<boolean> {
  const limite = new Date(agora - VISTO_A_CADA_MS);
  const r = await db.conselhoPadrinho.updateMany({ where: { estudoId, userId, OR: [...semValor("vistoEm"), { vistoEm: { lt: limite } }] }, data: { vistoEm: new Date(agora) } });
  return r.count > 0;
}

/** Tudo o que o ciclo sabe de UMA pessoa em UM estudo, pronto para decidir e para compor. */
export type Retrato = {
  estudoId: string; userId: string; nome: string; ehDono: boolean; padrinho: PadrinhoRow;
  estado: EstadoPessoa; ritmo: Ritmo; degrau: Degrau; motivo: string; canal: Canal | null;
  tz: string; licaoAtual: string | null; tarefa: Obj | null; ultimoContato: ContatoRow | null;
};

type Contexto = {
  estudo: Obj; conselho: ConselhoRow; arvore: NoEstudo[]; pessoas: string[]; nomes: Map<string, string>;
  padrinhos: PadrinhoRow[]; contatos: ContatoRow[]; nos: NoRow[]; tarefas: Obj[]; retratos: Retrato[];
  /** a consulta de presença falhou: não se sabe quem está na sala — o WhatsApp não sai (A3), o recado vai pelo app */
  semPresenca: boolean;
};

const JANELA_CONTATOS_MS = 21 * DIA;
/** Lê as fontes de um estudo e devolve o retrato de cada pessoa. Sem escrita quando `gravar` é false. */
export async function retratarEstudo(d: DepsCiclo, conselho: ConselhoRow, o: { gravar: boolean }): Promise<Contexto | null> {
  const env = d.env ?? process.env, agora = d.agora(), estudoId = conselho.estudoId;
  const estudo = await d.db.estudo.findUnique({ where: { id: estudoId } });
  if (!estudo) return null;
  // quem SAIU do estudo continua com a linha do padrinho: só acompanha quem ainda é dono ou membro
  const atuais = new Set([String(estudo.ownerId), ...(await d.db.estudoMembro.findMany({ where: { estudoId } })).map((g) => g.userId)]);
  const padrinhos = (await garantirPadrinhos(d.db, estudoId, { gravar: o.gravar })).filter((p) => atuais.has(p.userId));
  const pessoas = padrinhos.map((p) => p.userId);
  if (!pessoas.length) return null;
  const desde14 = new Date(agora - JANELA_CONTATOS_MS);
  let semPresenca = false;
  const [gente, users, tarefas, arquivos, conversas, contatos, nos, links, online] = await Promise.all([
    d.db.estudoMembro.findMany({ where: { estudoId } }),
    d.db.user.findMany({ where: { id: { in: pessoas } }, select: { id: true, name: true, progressoEstudos: true } }),
    d.db.estudoTarefa.findMany({ where: { estudoId } }).catch(() => [] as Obj[]),
    d.db.estudoArquivo.findMany({ where: { estudoId, autorId: { in: pessoas } } }).catch(() => [] as Obj[]),
    d.db.conversation.findMany({ where: { estudoId, userId: { in: pessoas } }, select: { userId: true, updatedAt: true } }).catch(() => [] as Obj[]),
    d.db.conselhoContato.findMany({ where: { estudoId, createdAt: { gte: desde14 } }, orderBy: { createdAt: "asc" } }),
    d.db.conselhoNo.findMany({ where: { estudoId }, orderBy: { nivel: "asc" } }),
    acompanharWhatsAppOn(env) ? d.db.whatsAppLink.findMany({ where: { userId: { in: pessoas } } }).catch(() => [] as Obj[]) : Promise.resolve([] as Obj[]),
    d.online(estudoId).catch(() => { semPresenca = true; return new Set<string>(); }),
  ]);
  // a escada não pode esquecer: quem não tem contato na janela traz o ÚLTIMO de antes (senão a pausa do degrau 4 se repetiria)
  for (const userId of pessoas) {
    if (contatos.some((c) => c.userId === userId && c.canal !== "dono")) continue;
    const [antigo] = (await d.db.conselhoContato.findMany({ where: { estudoId, userId, createdAt: { lt: desde14 } }, orderBy: { createdAt: "asc" } }).catch(() => [] as ContatoRow[])).filter((c) => c.canal !== "dono").slice(-1);
    if (antigo) contatos.unshift(antigo);
  }
  contatos.sort((x, y) => x.createdAt.getTime() - y.createdAt.getTime());
  const arvore = arvoreDe(estudo);
  const nomes = new Map(users.map((u) => [String(u.id), String(u.name ?? "")]));
  const l = limiaresDe(env);
  const retratos: Retrato[] = [];
  for (const padrinho of padrinhos) {
    const userId = padrinho.userId, ehDono = userId === String(estudo.ownerId);
    const progresso = limparMapa(users.find((u) => u.id === userId)?.progressoEstudos)[estudoId];
    const minhasTarefas = tarefas.filter((t) => t.donoId === userId);
    const meus = contatos.filter((c) => c.userId === userId);
    const ultimo = meus[meus.length - 1] ?? null;
    const sinais = sinaisDasFontes(userId, estudoId, {
      vistoEm: padrinho.vistoEm, progressoEm: progresso?.em,
      arquivos: arquivos.filter((a) => a.autorId === userId && a.origem !== "conselho").map((a) => a.updatedAt ?? a.createdAt),
      tarefas: minhasTarefas.map((t) => ({ ultimaAtividadeEm: t.ultimaAtividadeEm, pegaEm: t.pegaEm })),
      conversas: conversas.filter((c) => c.userId === userId).map((c) => c.updatedAt),
      respondidos: meus.map((c) => c.respondidoEm),
    }, agora);
    const link = links.find((k) => k.userId === userId);
    const quiet = normalizeQuiet(link?.quietHours ?? null);
    const entrou = ehDono ? ms(conselho.createdAt) : Math.max(ms(gente.find((g) => g.userId === userId)?.createdAt) ?? 0, ms(conselho.createdAt) ?? 0);
    const estado = estadoDaPessoa({
      userId, estudoId, sinais, desde: Math.max(entrou ?? 0, ms(padrinho.createdAt) ?? 0) || null,
      ultimoContato: ultimo ? { em: ultimo.createdAt, degrau: ultimo.degrau, respondidoEm: ultimo.respondidoEm } : null,
      online: online.has(userId), silenciado: padrinho.silenciado,
      temWhatsApp: !!(link?.verified && link?.optIn && link?.phone), ehDonoDoEstudo: ehDono,
      estudoConcluido: !!estudo.concluidoEm, quietAgora: inQuietHours(quiet, new Date(agora)),
    });
    const ritmo = ritmoDe(estado, agora, l);
    const { degrau, motivo } = proximoDegrau(estado, ritmo, agora, l);
    const tarefa = minhasTarefas.find((t) => t.estado !== "provada") ?? null;
    retratos.push({
      estudoId, userId, nome: nomes.get(userId) ?? "", ehDono, padrinho, estado, ritmo, degrau, motivo, canal: canalDoDegrau(degrau, estado),
      tz: quiet.tz ?? "America/Sao_Paulo", licaoAtual: progressoNaArvore(arvore, progresso?.feitas ?? []).atual?.no.titulo ?? null, tarefa, ultimoContato: ultimo,
    });
  }
  return { estudo, conselho, arvore, pessoas, nomes, padrinhos, contatos, nos, tarefas, retratos, semPresenca };
}

/** Os dados reais do recado: onde parou, a tarefa, o passo dela no último registro do conselho, a memória. */
export async function dadosDoRetrato(d: DepsCiclo, cx: Contexto, r: Retrato, degrau: Degrau): Promise<DadosDoContato> {
  const agora = d.agora();
  const agentKey = r.padrinho.agentKey;
  const papel = membrosDe(cx.conselho).find((m: MembroGuardado) => m.agentKey === agentKey)?.papel as PapelEspecialista | undefined;
  const passo = [...cx.nos].reverse().map((n) => registroDe(n)?.passos.find((p) => p.userId === r.userId)).find(Boolean);
  const base = baseDoRitmo(r.estado);
  const memoria = degrau <= 2 ? await d.memoria?.lerParaPadrinho({ estudoId: r.estudoId, pessoaId: r.userId, padrinhoKey: agentKey }).catch(() => "") : "";
  return {
    degrau, ritmo: r.ritmo, diasSemSinal: base == null ? null : (agora - base) / DIA,
    nomePessoa: r.nome, nomePadrinho: d.nomeDe(agentKey), papelPadrinho: (papel && ESPECIALISTAS[papel]?.rotulo) || "conselho",
    tituloEstudo: String(cx.estudo.titulo ?? "Estudo"), licaoAtual: r.licaoAtual, tarefa: r.tarefa?.titulo ?? null,
    passoCombinado: passo ? `${passo.passo} (${passo.onde})` : null, memoria: memoria ?? "",
    consequencia: mencaoDeConsequencia(r.tarefa, agora), ...(degrau === 3 ? { sumido: { nome: r.nome } } : {}),
  };
}

const outrosDe = (cx: Contexto, userId: string) => cx.pessoas.filter((u) => u !== userId).map((u) => cx.nomes.get(u)).filter((n) => primeiroNome(n) !== primeiroNome(cx.nomes.get(userId)));

/** Os contatos proativos que contam no orçamento de `userId`: os do conselho (menos os avisos ao dono sobre ELA) e os da Zaeon. */
async function feitosPara(d: DepsCiclo, userId: string, agora: number): Promise<ContatoFeito[]> {
  const desde = new Date(agora - 8 * DIA);
  const [meus, zaeon] = await Promise.all([
    d.db.conselhoContato.findMany({ where: { userId, createdAt: { gte: desde } } }),
    d.db.whatsAppMessage.findMany({ where: { userId, dir: "out", kind: { startsWith: "zaeon:" }, at: { gte: new Date(agora - 2 * DIA) } }, select: { kind: true, at: true } }).catch(() => [] as Obj[]),
  ]);
  return [
    ...meus.filter((c) => c.canal !== "dono").map((c) => ({ userId, estudoId: c.estudoId, em: c.createdAt.getTime(), kind: `conselho:${c.degrau}` })),
    // o aviso ao dono não chega à pessoa: conta só na semana do estudo (a escada dela), não no dia dela
    ...meus.filter((c) => c.canal === "dono").map((c) => ({ userId, estudoId: c.estudoId, em: c.createdAt.getTime(), kind: "dono" })),
    ...zaeon.map((z) => ({ userId, em: ms(z.at) ?? 0, kind: String(z.kind) })),
  ];
}
const contaNoDiaDela = (c: ContatoFeito) => c.kind !== "dono";

/** A1 para quem RECEBE: a pessoa (degraus 1, 2, 4) ou o dono do estudo (degrau 3). */
async function cabe(d: DepsCiclo, cx: Contexto, r: Retrato, degrau: Degrau, extras: ContatoFeito[]): Promise<boolean> {
  const agora = d.agora();
  const feitos = [...(await feitosPara(d, r.userId, agora)), ...extras.filter((e) => e.userId === r.userId)];
  const semana = orcamentoDe(feitos, { userId: r.userId, estudoId: r.estudoId, agora, tz: r.tz }).contatosSemanaNoEstudo;
  // quem RECEBE: a pessoa, ou o dono no degrau 3. O dia de quem recebe soma o que chegou a ele + os avisos "dono" dos estudos DELE.
  const quem = degrau === 3 ? String(cx.estudo.ownerId) : r.userId;
  const [recebidos, avisos] = await Promise.all([
    quem === r.userId ? Promise.resolve(feitos) : feitosPara(d, quem, agora),
    d.db.conselhoContato.findMany({ where: { canal: "dono", createdAt: { gte: new Date(agora - 2 * DIA) } } }),
  ]);
  const estudosDele = new Set<string>(String(cx.estudo.ownerId) === quem ? [r.estudoId] : []);
  for (const id of new Set(avisos.map((a) => a.estudoId))) if (!estudosDele.has(id) && String((await d.db.estudo.findUnique({ where: { id } }))?.ownerId) === quem) estudosDele.add(id);
  const hoje = orcamentoDe([
    ...recebidos.filter(contaNoDiaDela), ...(quem === r.userId ? [] : extras.filter((e) => e.userId === quem)),
    ...avisos.filter((a) => estudosDele.has(a.estudoId)).map((a) => ({ userId: quem, estudoId: a.estudoId, em: a.createdAt.getTime(), kind: "conselho:3" })),
  ], { userId: quem, estudoId: r.estudoId, agora, ...(quem === r.userId ? { tz: r.tz } : {}) }).contatosHoje;
  return cabeNoOrcamento({ contatosHoje: hoje, contatosSemanaNoEstudo: semana });
}

/** A resposta pela DM: mensagem HUMANA na conversa com o padrinho depois do contato → `respondidoEm` + Caderno da pessoa. */
async function colherRespostas(d: DepsCiclo, cx: Contexto): Promise<void> {
  const agora = d.agora();
  for (const c of cx.contatos) {
    if (c.respondidoEm || c.canal === "dono" || c.degrau === 4 && agora - c.createdAt.getTime() > 14 * DIA) continue;
    const ultimoDela = [...cx.contatos].reverse().find((x) => x.userId === c.userId && x.canal !== "dono");
    if (ultimoDela?.id !== c.id) continue; // só o último contato espera resposta
    const [canal] = await d.db.canal.findMany({ where: { ownerId: c.userId, dmAgente: c.agentKey }, orderBy: { createdAt: "asc" }, take: 1 }).catch(() => []);
    if (!canal) continue;
    const msgs = await d.db.canalMensagem.findMany({ where: { canalId: canal.id, autorTipo: "humano", autorId: c.userId, createdAt: { gt: c.createdAt } }, orderBy: { createdAt: "asc" } }).catch(() => [] as Obj[]);
    if (!msgs.length) continue;
    const quando = new Date(ms(msgs[0].createdAt) ?? agora);
    const u = await d.db.conselhoContato.updateMany({ where: { id: c.id, OR: semValor("respondidoEm") }, data: { respondidoEm: quando } });
    c.respondidoEm = quando;
    if (u.count) await d.memoria?.anotarContato({ estudoId: c.estudoId, pessoaId: c.userId, padrinhoKey: c.agentKey, texto: msgs.map((m) => String(m.texto ?? "")).join("\n").slice(0, 2000) }).catch(() => undefined);
  }
}

/**
 * Barato (2 leituras): o estudo foi apagado (o conselho órfão é encerrado e sai do tick) ou ninguém mexe nele nem abre a
 * sala há 30 dias. Evita montar o retrato inteiro e a consulta de presença de cada estudo parado, a cada tick.
 */
async function dormindo(d: DepsCiclo, conselho: ConselhoRow, agora: number): Promise<boolean> {
  const estudo = await d.db.estudo.findUnique({ where: { id: conselho.estudoId } }).catch(() => undefined);
  if (estudo === undefined) return false; // leitura falhou: decide o caminho completo
  if (!estudo) {
    await (d.db as unknown as { conselhoEstudo: { update(a: unknown): Promise<unknown> } }).conselhoEstudo.update({ where: { estudoId: conselho.estudoId }, data: { estado: "encerrado" } }).catch(() => undefined);
    return true;
  }
  const corte = agora - JANELA_ATIVIDADE_MS;
  if ((ms(estudo.updatedAt) ?? 0) > corte || (ms(conselho.updatedAt) ?? 0) > corte) return false;
  const padrinhos = await d.db.conselhoPadrinho.findMany({ where: { estudoId: conselho.estudoId } }).catch(() => null);
  if (!padrinhos) return false;
  return !padrinhos.some((p) => (ms(p.vistoEm) ?? 0) > corte || (ms(p.createdAt) ?? 0) > corte);
}

/** O tick. Barato: sem modelo (só no `seco`, que compõe o texto de UMA pessoa sem gravar nem mandar). */
export async function rodarCiclo(d: DepsCiclo, o: { seco?: boolean; userId?: string } = {}): Promise<ResultadoCiclo> {
  const env = d.env ?? process.env, agora = d.agora();
  const out: ResultadoCiclo = { ligado: acompanharOn(env), estudos: 0, pessoas: 0, degraus: { 1: 0, 2: 0, 3: 0, 4: 0 }, pulados: { orcamento: 0, quiet: 0, silenciado: 0, online: 0 }, ...(o.seco ? { seco: [] } : {}) };
  if (!out.ligado) return out;
  const conselhos = (await d.db.conselhoEstudo.findMany({ where: { estado: "ativo" } }));
  const enfileirados: ContatoFeito[] = []; // quem já ganhou um contato NESTE tick (o "1 por dia" soma os estudos)
  for (const conselho of conselhos) {
    if (!o.seco && (await dormindo(d, conselho, agora))) continue;
    let cx = await retratarEstudo(d, conselho, { gravar: !o.seco }).catch((e) => { console.warn("[acompanhar] estudo pulado:", conselho.estudoId, (e as Error)?.message); return null; });
    if (!cx) continue;
    const vivo = Math.max(ms(cx.estudo.updatedAt) ?? 0, ms(conselho.updatedAt) ?? 0, ...cx.retratos.map((r) => r.estado.ultimoSinal ?? 0));
    if (agora - vivo >= JANELA_ATIVIDADE_MS) continue; // sem atividade há 30 dias: o acompanhante já pausou todo mundo
    if (!o.seco && cx.contatos.some((c) => !c.respondidoEm && c.canal !== "dono")) {
      await colherRespostas(d, cx).catch(() => undefined);
      cx = (await retratarEstudo(d, conselho, { gravar: true }).catch(() => null)) ?? cx;
    }
    out.estudos++;
    for (const r of cx.retratos) {
      if (o.userId && r.userId !== o.userId) continue;
      out.pessoas++;
      if (o.seco) {
        const degrau = (r.degrau || 1) as Degrau;
        const dados = await dadosDoRetrato(d, cx, r, degrau);
        const { texto } = await comporContato(dados, { modelo: d.modelo, persona: d.persona(r.padrinho.agentKey), agentKey: r.padrinho.agentKey, userId: r.userId, outros: outrosDe(cx, r.userId) });
        out.seco!.push({ estudoId: r.estudoId, userId: r.userId, degrau, canal: canalDoDegrau(degrau, r.estado), hipotetico: r.degrau === 0, texto });
        continue;
      }
      if (r.degrau === 0) {
        if (r.motivo === "quiet") out.pulados.quiet++;
        else if (r.motivo === "silenciado") out.pulados.silenciado++;
        else if (r.motivo === "recente" && r.estado.online) out.pulados.online++;
        continue;
      }
      if (!(await cabe(d, cx, r, r.degrau, enfileirados))) { out.pulados.orcamento++; continue; }
      const chave = chaveDoContato(r.estudoId, r.userId, diaLocal(agora, r.tz), r.degrau);
      const destinatario = r.degrau === 3 ? String(cx.estudo.ownerId) : r.userId;
      enfileirados.push({ userId: destinatario, estudoId: r.estudoId, em: agora, kind: `conselho:${r.degrau}` });
      if (destinatario !== r.userId) enfileirados.push({ userId: r.userId, estudoId: r.estudoId, em: agora, kind: "dono" });
      await d.enfileirar({ tipo: "contato", estudoId: r.estudoId, userId: r.userId, degrau: r.degrau, chave });
      out.degraus[r.degrau as 1 | 2 | 3 | 4]++;
    }
  }
  return out;
}

export type ResultadoContato = "enviado" | "ja" | "desligado" | "mudou" | "orcamento" | "sem_estudo";
/** O job "contato": confere de novo (o mundo pode ter mudado), grava o contato (chave única) e SÓ ENTÃO manda. */
export async function fazerContato(d: DepsCiclo, job: JobContato): Promise<ResultadoContato> {
  const env = d.env ?? process.env, agora = d.agora();
  if (!acompanharOn(env)) return "desligado";
  if (await d.db.conselhoContato.findUnique({ where: { chave: job.chave } })) return "ja";
  const conselho = await d.db.conselhoEstudo.findUnique({ where: { estudoId: job.estudoId } });
  if (!conselho || conselho.estado !== "ativo") return "sem_estudo";
  const cx = await retratarEstudo(d, conselho, { gravar: true });
  const r = cx?.retratos.find((x) => x.userId === job.userId);
  if (!cx || !r) return "sem_estudo";
  if (r.degrau !== job.degrau) return "mudou"; // voltou sinal, respondeu, silenciou, entrou no silêncio… o próximo tick decide
  if (!(await cabe(d, cx, r, r.degrau, []))) return "orcamento";

  const agentKey = r.padrinho.agentKey, nome = d.nomeDe(agentKey), avatar = d.avatarDe?.(agentKey) ?? null;
  const dados = await dadosDoRetrato(d, cx, r, r.degrau);
  const { texto } = await comporContato(dados, { modelo: d.modelo, persona: d.persona(agentKey), agentKey, userId: r.userId, outros: outrosDe(cx, r.userId) });
  let canal: Canal = r.canal ?? "dm";
  if (canal === "whatsapp" && (!d.whatsapp || !acompanharWhatsAppOn(env) || cx.semPresenca)) canal = "dm"; // sem saber quem está na sala, WhatsApp não (A3)
  let contato: ContatoRow;
  try {
    contato = await d.db.conselhoContato.create({ data: {
      estudoId: r.estudoId, userId: r.userId, agentKey, degrau: r.degrau, canal, chave: job.chave, texto, respondidoEm: null,
      fioAbertoAte: canal === "dono" || r.degrau === 4 ? null : new Date(agora + FIO_MS),
    } });
  } catch (e) { if (ehUnico(e)) return "ja"; throw e; }

  try {
    if (canal === "board") await d.publicar(r.estudoId, EV_CONSELHO_RECADO, wireRecado(r.userId, agentKey));
    else if (canal === "dono") await d.dm({ userId: String(cx.estudo.ownerId), agentKey, nome, avatar, texto });
    else if (canal === "whatsapp") {
      const w = await d.whatsapp!({ userId: r.userId, agentKey, texto, chave: job.chave, degrau: r.degrau });
      if (!w.sent) { // o WhatsApp recusou (silêncio, plano, sem vínculo…): o recado não se perde, vai in-app
        await d.dm({ userId: r.userId, agentKey, nome, avatar, texto });
        await d.db.conselhoContato.updateMany({ where: { id: contato.id }, data: { canal: "dm", degrau: 1 } }); // não houve WhatsApp: a escada não sobe para "avisar o dono"
      }
    } else await d.dm({ userId: r.userId, agentKey, nome, avatar, texto });
  } catch (e) {
    // o contato JÁ conta no orçamento (no máximo uma vez): não reenviamos, só registramos
    console.warn("[acompanhar] envio falhou:", job.chave, (e as Error)?.message);
  }
  return "enviado";
}
