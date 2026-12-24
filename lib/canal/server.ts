/**
 * lib/canal/server.ts — helpers SERVER das rotas /api/canal (sessão, roster do canal, wire).
 * Prisma singleton; nada de UI. Flag: todas as rotas chamam `exigirFlag()` primeiro.
 */
import { lerReacoes, reacoesParaWire, previaDaResposta, TEXTO_APAGADA } from "@/lib/mensagens/acoes";
import { lerEnquete, enqueteParaWire, lerAnexos } from "@/lib/mensagens/extras";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import { escritorioCowork } from "@/lib/canal/flags";
import { mensagensOn } from "@/lib/mensagens/flags";
import { rosterComMentores, mergeProfiles, publicView, type AgentView } from "@/lib/agents/roster";
import type { MensagemWire } from "@/lib/canal/realtime";
import { agentesDasSalas } from "@/lib/canal/agentesSalas";
import { tipoDoAutor } from "@/lib/canal/presenca";

export const OBJECT_ID_RE = /^[a-f0-9]{24}$/i;
export const isObjectId = (v: unknown): v is string => typeof v === "string" && OBJECT_ID_RE.test(v);

export type Usuario = { id: string; name: string | null; image: string | null; email: string; role: string | null; sessionRole?: string | null };

/** Usuário logado (id do banco). null = anônimo. */
export async function sessaoUsuario(): Promise<Usuario | null> {
  const session = await getServerSession(authOptions).catch(() => null);
  const email = session?.user?.email;
  if (!email) return null;
  const u = await prisma.user.findUnique({ where: { email }, select: { id: true, name: true, image: true, role: true } });
  return u ? { ...u, email, sessionRole: (session?.user as { role?: string } | undefined)?.role ?? null } : null;
}

/** 404 quando a flag está desligada (merge não muda nada até ligar). As Mensagens usam os mesmos canais: qualquer
 *  uma das duas flags abre as rotas /api/canal. */
export function exigirFlag(): NextResponse | null {
  return escritorioCowork() || mensagensOn() ? null : NextResponse.json({ error: "Not found" }, { status: 404 });
}

/** Roster completo (seed + banco + profiles), com `ativo` aplicado. */
export async function rosterCompleto(): Promise<AgentView[]> {
  const [mentores, profiles] = await Promise.all([
    prisma.mentorTemplate.findMany({ select: { slug: true, name: true, course: true, emoji: true, personaText: true, order: true } }).catch(() => []),
    prisma.agentProfile.findMany().catch(() => []),
  ]);
  return mergeProfiles(rosterComMentores(mentores), profiles).filter((a) => a.ativo && a.conversacional);
}

/** Agentes que ESTE usuário pode convocar no canal — os MESMOS de todas as outras salas (o escritório é só outra forma de
 *  chamar um ou mais deles, pedido do dono): TODAS as personas da plataforma (Zaeon, Aura, Nina, Caio, Téo, Zenita, Davi,
 *  Scholar, Examiner — as que conversam) + os mentores que ele contratou (os mesmos do seletor do chat) + os já presentes
 *  no canal. `AGENTES_BASE` = a Aura, que vem primeiro. */
export const AGENTES_BASE: readonly string[] = ["aura"];
export async function agentesDoCanal(userId: string, canalAgentes: string[] = []): Promise<AgentView[]> {
  const [roster, plugs] = await Promise.all([
    rosterCompleto(),
    prisma.pluggedMentor.findMany({ where: { userId, enabled: true }, select: { templateId: true } }).catch(() => []),
  ]);
  const slugs = new Set<string>([...AGENTES_BASE, ...agentesDasSalas(roster)]);
  for (const k of canalAgentes) slugs.add(k);
  if (plugs.length) {
    const tpls = await prisma.mentorTemplate.findMany({ where: { id: { in: plugs.map((p) => p.templateId) } }, select: { slug: true } }).catch(() => []);
    for (const t of tpls) slugs.add(t.slug);
  }
  return roster.filter((a) => slugs.has(a.agentKey));
}

export type Pessoa = { id: string; nome: string; avatar: string | null };
export async function pessoas(ids: string[]): Promise<Map<string, Pessoa>> {
  const uniq = [...new Set(ids.filter(isObjectId))];
  if (!uniq.length) return new Map();
  const rows = await prisma.user.findMany({ where: { id: { in: uniq } }, select: { id: true, name: true, image: true } }).catch(() => []);
  return new Map(rows.map((r) => [r.id, { id: r.id, nome: r.name || "Alguém", avatar: r.image ?? null }]));
}

type MsgRow = {
  id: string; canalId: string; autorTipo: string; autorId: string; texto: string; mencoes: string[]; createdAt: Date;
  // #978 PR 2 (opcionais: as linhas antigas não têm)
  reacoes?: unknown; editadaEm?: Date | null; apagadaEm?: Date | null; respondeA?: string | null;
  // #991 PR 2 (opcionais também). `salvaPor` NUNCA vai no fio: cada um só sabe se ELE salvou (lib/mensagens/extras comSalva)
  salvaPor?: string[]; mencionados?: string[]; enquete?: unknown; anexos?: unknown;
};

export function paraWire(m: MsgRow, gente: Map<string, Pessoa>, agentes: AgentView[]): MensagemWire {
  const ag = m.autorTipo === "agente" ? agentes.find((a) => a.agentKey === m.autorId) : null;
  // humano e "sistema" (#423: o aviso "fulano entrou") apontam pra uma pessoa
  const p = m.autorTipo !== "agente" ? gente.get(m.autorId) : null;
  return {
    id: m.id, canalId: m.canalId, autorTipo: tipoDoAutor(m.autorTipo), autorId: m.autorId,
    texto: m.texto, mencoes: m.mencoes ?? [], createdAt: new Date(m.createdAt).toISOString(),
    autorNome: ag?.nome ?? p?.nome ?? (m.autorTipo === "agente" ? m.autorId : "Alguém"),
    autorAvatar: ag?.avatarUrl ?? p?.avatar ?? null,
    ...extrasDaMensagem(m),
  };
}

/** #978 PR 2: apagada (sem o texto), editada e reações — só quando existem (as mensagens antigas saem iguais a antes) */
function extrasDaMensagem(m: MsgRow): Partial<MensagemWire> {
  const x: Partial<MensagemWire> = {};
  if (m.apagadaEm) { x.apagada = true; x.texto = ""; x.mencoes = []; return x; }
  if (m.editadaEm) x.editada = true;
  const r = reacoesParaWire(lerReacoes(m.reacoes));
  if (r.length) x.reacoes = r;
  // #991 PR 2: pessoas marcadas (8), enquete (9) e anexos (13)
  if (m.mencionados?.length) x.mencionados = m.mencionados;
  const e = lerEnquete(m.enquete);
  if (e) x.enquete = enqueteParaWire(e);
  const a = lerAnexos(m.anexos);
  if (a.length) x.anexos = a;
  return x;
}

/**
 * #978 PR 2: põe em cada resposta o trecho da mensagem respondida. As que não estão nesta página são buscadas de uma
 * vez (só da mesma conversa).
 */
export async function comRespostas(rows: readonly MsgRow[], wires: MensagemWire[], gente: Map<string, Pessoa>, agentes: AgentView[]): Promise<MensagemWire[]> {
  const ids = [...new Set(rows.map((r) => r.respondeA).filter((x): x is string => !!x && isObjectId(x)))];
  if (!ids.length) return wires;
  const aqui = new Map(rows.map((r) => [r.id, r]));
  const faltam = ids.filter((id) => !aqui.has(id));
  const canalId = rows[0]!.canalId;
  const buscadas = faltam.length
    ? await prisma.canalMensagem.findMany({ where: { id: { in: faltam }, canalId } }).catch(() => [])
    : [];
  for (const b of buscadas) aqui.set(b.id, b as MsgRow);
  const quemFalta = buscadas.filter((b) => b.autorTipo !== "agente" && !gente.has(b.autorId)).map((b) => b.autorId);
  const maisGente = quemFalta.length ? await pessoas(quemFalta) : new Map<string, Pessoa>();
  return wires.map((w, i) => {
    const alvo = rows[i]?.respondeA ? aqui.get(rows[i]!.respondeA!) : undefined;
    if (!rows[i]?.respondeA) return w;
    if (!alvo) return { ...w, respondeA: { id: rows[i]!.respondeA!, autorNome: "", texto: TEXTO_APAGADA, apagada: true } };
    const ag = alvo.autorTipo === "agente" ? agentes.find((a) => a.agentKey === alvo.autorId) : null;
    const nome = ag?.nome ?? gente.get(alvo.autorId)?.nome ?? maisGente.get(alvo.autorId)?.nome ?? (alvo.autorTipo === "agente" ? alvo.autorId : "Alguém");
    return { ...w, respondeA: alvo.apagadaEm
      ? { id: alvo.id, autorId: alvo.autorId, autorNome: nome, texto: TEXTO_APAGADA, apagada: true }
      : { id: alvo.id, autorId: alvo.autorId, autorNome: nome, texto: previaDaResposta(alvo.texto) } };
  });
}

export const agentesPublicos = (list: AgentView[]) => list.map(publicView);
export { prisma };
