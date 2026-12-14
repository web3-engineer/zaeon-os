/**
 * lib/mensagens/lista.ts — a LISTA de conversas das Mensagens (estilo WhatsApp). PURO.
 * Duas seções: "Seus agentes" (todo agente que a pessoa pode chamar, com ou sem conversa ainda — a primeira mensagem
 * cria) e "Conversas" (as privadas com pessoas, dmCom, e os grupos/escritórios), pela última mensagem.
 */
import { AGENTES_CHAT } from "@/lib/agents/chatAgentes";

export type TipoItem = "agente" | "pessoa" | "grupo";
export type ItemLista = {
  /** o canalId; null = agente sem conversa ainda */
  id: string | null;
  tipo: TipoItem;
  /** agentKey | userId do outro lado | canalId */
  chave: string;
  titulo: string;
  avatar: string | null;
  /** autorNome vazio = aviso do sistema ("Fulana entrou na conversa"): a prévia sai sem prefixo (#968) */
  ultima: { texto: string; em: string; autorNome: string } | null;
  naoLidas: number;
  /** #963: conversa com pessoa — a última vez que ela apareceu (ISO; null = nunca). Ausente nos outros tipos. */
  vistoEm?: string | null;
  /** #963: eu silenciei esta conversa (não conta no selo) */
  silenciada?: boolean;
  /** #968: agente — o que ele faz ("Estudos, pesquisa e conversa"), no lugar do "Conversar" */
  papel?: string;
  /** #968: grupo — até 2 membros (fora eu) para a foto empilhada */
  membros?: { chave: string; nome: string; avatar: string | null }[];
};
export type CanalLinha = { id: string; ownerId: string; titulo: string; dmCom: string | null; dmAgente: string | null; createdAt: Date; updatedAt: Date; membros?: readonly string[] };
export type UltimaLinha = { autorTipo: string; autorId: string; texto: string; createdAt: Date };
export type AgenteLinha = { agentKey: string; nome: string; avatarUrl: string | null; area?: string | null; bio?: string | null };
export type PessoaLinha = { nome: string; avatar: string | null };

export const PREVIA_MAX = 120;

/** #968: o papel curto do agente — o do seletor do chat, senão a área do crachá, senão a frase da persona (sem ponto). */
export function papelDoAgente(a: AgenteLinha): string {
  const doChat = AGENTES_CHAT.find((x) => x.id === a.agentKey)?.papel;
  const frase = (doChat || a.area?.trim() || a.bio?.trim() || "").replace(/\.$/, "");
  return frase || "Agente da Zaeon";
}

/** #968: até 2 pessoas de um grupo (o dono e os membros, fora eu), na ordem em que entraram — para a foto empilhada. */
export function membrosDaFoto(c: { ownerId: string; membros?: readonly string[] }, eu: string): string[] {
  return [...new Set([c.ownerId, ...(c.membros ?? [])])].filter((id) => id && id !== eu).slice(0, 2);
}

/** Corrida entre abas pode criar duas conversas com o mesmo agente: fica só a mais ANTIGA (a lista, o selo e o
 *  /api/mensagens/agente concordam). Mantém a ordem das demais. */
export function semDuplicadas<C extends { id: string; dmAgente?: string | null; createdAt: Date }>(canais: readonly C[]): C[] {
  const velha = new Map<string, C>();
  for (const c of canais) {
    if (!c.dmAgente) continue;
    const ja = velha.get(c.dmAgente);
    if (!ja || c.createdAt.getTime() < ja.createdAt.getTime()) velha.set(c.dmAgente, c);
  }
  return canais.filter((c) => !c.dmAgente || velha.get(c.dmAgente) === c);
}
const previa = (t: string) => t.replace(/\s+/g, " ").trim().slice(0, PREVIA_MAX);

export function montarLista(e: {
  eu: string;
  canais: readonly CanalLinha[];
  ultimas: ReadonlyMap<string, UltimaLinha>;
  naoLidas: ReadonlyMap<string, number>;
  agentes: readonly AgenteLinha[];
  pessoas: ReadonlyMap<string, PessoaLinha>;
}): { agentes: ItemLista[]; conversas: ItemLista[] } {
  const nomeAgente = new Map(e.agentes.map((a) => [a.agentKey, a]));
  const ultimaDe = (canalId: string): ItemLista["ultima"] => {
    const u = e.ultimas.get(canalId);
    if (!u) return null;
    const autorNome = u.autorTipo === "sistema" ? ""
      : u.autorId === e.eu ? "Você"
      : u.autorTipo === "agente" ? nomeAgente.get(u.autorId)?.nome ?? u.autorId
      : e.pessoas.get(u.autorId)?.nome ?? "Alguém";
    return { texto: previa(u.texto), em: u.createdAt.toISOString(), autorNome };
  };
  const quando = (i: ItemLista, c?: CanalLinha) => (i.ultima ? Date.parse(i.ultima.em) : c ? c.updatedAt.getTime() : 0);

  // ── agentes: a conversa mais ANTIGA de cada agentKey (corrida entre abas cria duas; a velha ganha)
  const dmDe = new Map<string, CanalLinha>();
  for (const c of e.canais) {
    if (!c.dmAgente) continue;
    const ja = dmDe.get(c.dmAgente);
    if (!ja || c.createdAt.getTime() < ja.createdAt.getTime()) dmDe.set(c.dmAgente, c);
  }
  const chaves = [...e.agentes.map((a) => a.agentKey), ...[...dmDe.keys()].filter((k) => !nomeAgente.has(k))];
  const linhasAgente = chaves.map((k, ordem) => {
    const c = dmDe.get(k);
    const a = nomeAgente.get(k);
    const item: ItemLista = {
      id: c?.id ?? null, tipo: "agente", chave: k, titulo: a?.nome ?? c?.titulo ?? k, avatar: a?.avatarUrl ?? null,
      papel: papelDoAgente(a ?? { agentKey: k, nome: k, avatarUrl: null }),
      ultima: c ? ultimaDe(c.id) : null, naoLidas: c ? e.naoLidas.get(c.id) ?? 0 : 0,
    };
    return { item, c, ordem };
  });
  linhasAgente.sort((x, y) => {
    if (x.item.chave === "aura" || y.item.chave === "aura") return x.item.chave === "aura" ? -1 : 1;
    if (!!x.c !== !!y.c) return x.c ? -1 : 1;
    if (x.c && y.c) return quando(y.item, y.c) - quando(x.item, x.c);
    return x.ordem - y.ordem;
  });

  // ── conversas: privadas com pessoas + grupos
  const conversas = e.canais.filter((c) => !c.dmAgente).map((c) => {
    if (c.dmCom) {
      const outro = c.ownerId === e.eu ? c.dmCom : c.ownerId;
      const p = e.pessoas.get(outro);
      return { c, item: { id: c.id, tipo: "pessoa" as const, chave: outro, titulo: p?.nome ?? "Alguém", avatar: p?.avatar ?? null, ultima: ultimaDe(c.id), naoLidas: e.naoLidas.get(c.id) ?? 0 } };
    }
    const membros = membrosDaFoto(c, e.eu).map((id) => ({ chave: id, nome: e.pessoas.get(id)?.nome ?? "Alguém", avatar: e.pessoas.get(id)?.avatar ?? null }));
    return { c, item: { id: c.id, tipo: "grupo" as const, chave: c.id, titulo: c.titulo, avatar: null, ultima: ultimaDe(c.id), naoLidas: e.naoLidas.get(c.id) ?? 0, membros } };
  });
  conversas.sort((x, y) => quando(y.item, y.c) - quando(x.item, x.c));

  return { agentes: linhasAgente.map((l) => l.item), conversas: conversas.map((l) => l.item) };
}
