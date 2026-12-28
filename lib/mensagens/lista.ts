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
  /** #1026 (item 9): quando ela avisou que saiu (ISO); null = não saiu */
  saiuEm?: string | null;
  /** #963: eu silenciei esta conversa (não conta no selo) */
  silenciada?: boolean;
  /** #968: eu fixei esta conversa no topo de "Conversas" */
  fixada?: boolean;
  /** #978 PR 2: eu arquivei esta conversa (fica em "Arquivadas" até chegar mensagem nova) */
  arquivada?: boolean;
  /** #991 PR 2 (item 8): há mensagem não lida que me marca com @ (a conversa mostra o "@" — mesmo silenciada) */
  mencionado?: boolean;
  /** #968: agente — o que ele faz ("Estudos, pesquisa e conversa"), no lugar do "Conversar" */
  papel?: string;
  /** #968: grupo — até 2 membros (fora eu) para a foto empilhada */
  membros?: { chave: string; nome: string; avatar: string | null }[];
  /** #968 PR 2: grupo — quantas pessoas estão nele, contando eu (o topo da conversa diz "Você, Fulana e mais 2") */
  pessoasNoGrupo?: number;
  /** #972: grupo — os agentes que estão nele (Canal.agentes), para a foto e para o "Você, Giulia e Zaeon" do topo */
  agentesNoGrupo?: { chave: string; nome: string; avatar: string | null }[];
};
export type CanalLinha = { id: string; ownerId: string; titulo: string; dmCom: string | null; dmAgente: string | null; createdAt: Date; updatedAt: Date; membros?: readonly string[]; agentes?: readonly string[] };
export type UltimaLinha = { autorTipo: string; autorId: string; texto: string; createdAt: Date };
export type AgenteLinha = { agentKey: string; nome: string; avatarUrl: string | null; area?: string | null; bio?: string | null };
export type PessoaLinha = { nome: string; avatar: string | null };

export const PREVIA_MAX = 120;

/** #968: no máximo 5 conversas fixadas (a rota recusa a 6ª com este texto) */
export const MAX_FIXADAS = 5;
export const TEXTO_LIMITE_FIXADAS = `Você já fixou ${MAX_FIXADAS} conversas. Desafixe uma para fixar esta.`;

const quandoFoi = (i: ItemLista) => (i.ultima ? Date.parse(i.ultima.em) : 0);

/**
 * #968: a seção "Conversas" com as fixadas no topo (entre elas, a mais recente primeiro). Uma conversa com agente
 * fixada sobe para cá e sai de "Agentes com conversa". As outras mantêm a ordem que já tinham.
 */
export function separarFixadas(conversas: readonly ItemLista[], agentesComConversa: readonly ItemLista[]): { conversas: ItemLista[]; agentes: ItemLista[] } {
  const fixadas = [...conversas, ...agentesComConversa].filter((i) => i.fixada).sort((a, b) => quandoFoi(b) - quandoFoi(a));
  // #988: os agentes com conversa na ordem da mais recente (antes seguiam a ordem da fileira)
  return { conversas: [...fixadas, ...conversas.filter((i) => !i.fixada)], agentes: agentesComConversa.filter((i) => !i.fixada).sort((a, b) => quandoFoi(b) - quandoFoi(a)) };
}

/** #968: o papel curto do agente — o do seletor do chat, senão a área do crachá, senão a frase da persona (sem ponto). */
export function papelDoAgente(a: AgenteLinha): string {
  const doChat = AGENTES_CHAT.find((x) => x.id === a.agentKey)?.papel;
  const frase = (doChat || a.area?.trim() || a.bio?.trim() || "").replace(/\.$/, "");
  return frase || "Agente da Zaeon";
}

/** #972: o topo do grupo mostra no máximo estes nomes além do "Você"; o resto vira "mais N" */
export const NOMES_NO_TOPO = 3;

/**
 * #968 PR 2: o que o topo do grupo diz embaixo do nome — quem está nele, começando por mim: "Você e Giulia",
 * "Você, Giulia e Rafa", "Você, Giulia, Rafa e mais 2". Sem ninguém além de mim (ou sem saber): "grupo".
 * #972: os agentes do grupo também contam, depois das pessoas ("Você, Giulia e Zaeon").
 */
export function textoDoGrupo(membros: readonly { nome: string }[] | undefined, pessoasNoGrupo?: number, agentes?: readonly { nome: string }[]): string {
  const pessoas = (membros ?? []).map((m) => m.nome);
  const ags = (agentes ?? []).map((a) => a.nome);
  const nomes = [...pessoas, ...ags].slice(0, NOMES_NO_TOPO);
  if (!nomes.length) return "grupo";
  const outrasPessoas = Math.max(pessoas.length, (pessoasNoGrupo ?? pessoas.length + 1) - 1);
  const resto = Math.max(0, outrasPessoas + ags.length - nomes.length);
  const partes = ["Você", ...nomes, ...(resto ? [`mais ${resto}`] : [])];
  return `${partes.slice(0, -1).join(", ")} e ${partes.at(-1)}`;
}

/**
 * #972: a prévia do aviso de entrada fica curta — "Fulana entrou na conversa". O aviso inteiro ("… aceitou o convite e
 * entrou na conversa") ocupava a linha toda e cortava antes do que importa. Na conversa aberta o aviso segue inteiro.
 */
export function previaDoAviso(texto: string): string {
  return texto.replace(/ aceitou o convite e entrou na conversa$/, " entrou na conversa");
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
    return { texto: previa(autorNome ? u.texto : previaDoAviso(u.texto)), em: u.createdAt.toISOString(), autorNome };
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
  // #972: ordem FIXA — a Aura primeiro e depois a ordem dos agentes. Antes ia pela conversa mais recente: as fotos da
  // fileira trocavam de lugar a cada mensagem e o agente pouco usado sumia no "ver todos". A conversa com o agente
  // continua embaixo, em "Agentes com conversa", pela mais recente.
  linhasAgente.sort((x, y) => {
    if (x.item.chave === "aura" || y.item.chave === "aura") return x.item.chave === "aura" ? -1 : 1;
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
    const pessoasNoGrupo = new Set([c.ownerId, ...(c.membros ?? []), e.eu]).size;
    // #972: só os agentes que a pessoa conhece (com nome e foto); uma chave solta não vira nome no topo
    const agentesNoGrupo = [...new Set(c.agentes ?? [])].flatMap((k) => {
      const a = nomeAgente.get(k);
      return a ? [{ chave: k, nome: a.nome, avatar: a.avatarUrl ?? null }] : [];
    });
    return { c, item: { id: c.id, tipo: "grupo" as const, chave: c.id, titulo: c.titulo, avatar: null, ultima: ultimaDe(c.id), naoLidas: e.naoLidas.get(c.id) ?? 0, membros, pessoasNoGrupo, agentesNoGrupo } };
  });
  conversas.sort((x, y) => quando(y.item, y.c) - quando(x.item, x.c));

  return { agentes: linhasAgente.map((l) => l.item), conversas: conversas.map((l) => l.item) };
}
