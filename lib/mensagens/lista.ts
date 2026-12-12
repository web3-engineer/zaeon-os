/**
 * lib/mensagens/lista.ts — a LISTA de conversas das Mensagens (estilo WhatsApp). PURO.
 * Duas seções: "Seus agentes" (todo agente que a pessoa pode chamar, com ou sem conversa ainda — a primeira mensagem
 * cria) e "Conversas" (as privadas com pessoas, dmCom, e os grupos/escritórios), pela última mensagem.
 */
export type TipoItem = "agente" | "pessoa" | "grupo";
export type ItemLista = {
  /** o canalId; null = agente sem conversa ainda */
  id: string | null;
  tipo: TipoItem;
  /** agentKey | userId do outro lado | canalId */
  chave: string;
  titulo: string;
  avatar: string | null;
  ultima: { texto: string; em: string; autorNome: string } | null;
  naoLidas: number;
  /** #963: conversa com pessoa — a última vez que ela apareceu (ISO; null = nunca). Ausente nos outros tipos. */
  vistoEm?: string | null;
  /** #963: eu silenciei esta conversa (não conta no selo) */
  silenciada?: boolean;
};
export type CanalLinha = { id: string; ownerId: string; titulo: string; dmCom: string | null; dmAgente: string | null; createdAt: Date; updatedAt: Date };
export type UltimaLinha = { autorTipo: string; autorId: string; texto: string; createdAt: Date };
export type AgenteLinha = { agentKey: string; nome: string; avatarUrl: string | null };
export type PessoaLinha = { nome: string; avatar: string | null };

export const PREVIA_MAX = 120;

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
    const autorNome = u.autorId === e.eu ? "Você"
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
    return { c, item: { id: c.id, tipo: "grupo" as const, chave: c.id, titulo: c.titulo, avatar: null, ultima: ultimaDe(c.id), naoLidas: e.naoLidas.get(c.id) ?? 0 } };
  });
  conversas.sort((x, y) => quando(y.item, y.c) - quando(x.item, x.c));

  return { agentes: linhasAgente.map((l) => l.item), conversas: conversas.map((l) => l.item) };
}
