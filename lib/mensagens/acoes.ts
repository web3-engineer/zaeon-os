/**
 * lib/mensagens/acoes.ts — #978 PR 2: responder, reagir, editar e apagar mensagens; apagar e arquivar conversas. PURO.
 *
 * Regras (como no WhatsApp):
 *   - reação: uma por pessoa em cada mensagem; a mesma de novo tira; outra troca;
 *   - editar: só a minha mensagem de texto, até PRAZO_EDITAR_MS depois de enviar;
 *   - apagar para mim: qualquer mensagem (some só da minha tela);
 *   - apagar para todos: só a minha, até PRAZO_APAGAR_TODOS_MS — fica "Mensagem apagada" no lugar.
 * Nada sai do banco de verdade: apagar só MARCA (apagadaEm / apagadaPara). Reverter o código não perde dado.
 */
import { EMOJIS_AGENTES, ehEmojiAgente } from "./emojisAgentes";
import { legendaDe, lerAnexos, primeiraFoto, textoComFoto } from "./extras";

export const REACOES = ["👍", "❤️", "😂", "✅", "❓"] as const;
/** #981: além dos 5 de sempre, as figurinhas dos agentes (código sem os dois-pontos, ex.: "aura-adorei") */
export type Reacao = (typeof REACOES)[number] | (string & {});
export const TODAS_REACOES: readonly string[] = [...REACOES, ...EMOJIS_AGENTES.map((e) => e.codigo)];
export const ehReacao = (v: unknown): v is Reacao => typeof v === "string" && ((REACOES as readonly string[]).includes(v) || ehEmojiAgente(v));

export const PRAZO_EDITAR_MS = 15 * 60_000;
export const PRAZO_APAGAR_TODOS_MS = 24 * 60 * 60_000;
export const TEXTO_APAGADA = "Mensagem apagada";
export const RESPOSTA_PREVIA_MAX = 120;
/** o mesmo limite do POST /api/canal/[id]/mensagem (MAX_TEXTO) */
export const MAX_TEXTO_MENSAGEM = 4000;

/** o que vem do banco (Json) → { emoji: [userIds] }, só com emojis da lista e ids sem repetir */
export type Reacoes = Partial<Record<string, string[]>>;
export function lerReacoes(v: unknown): Reacoes {
  const r: Reacoes = {};
  if (!v || typeof v !== "object" || Array.isArray(v)) return r;
  for (const [k, ids] of Object.entries(v as Record<string, unknown>)) {
    if (!ehReacao(k) || !Array.isArray(ids)) continue;
    const ok = [...new Set(ids.filter((x): x is string => typeof x === "string" && x.length > 0))];
    if (ok.length) r[k] = ok;
  }
  return r;
}

/** eu reajo com `emoji`: a mesma de novo tira; outra troca (uma reação por pessoa) */
export function alternarReacao(atual: Reacoes, emoji: Reacao, eu: string): Reacoes {
  const tinha = atual[emoji]?.includes(eu) ?? false;
  const r: Reacoes = {};
  for (const k of TODAS_REACOES) {
    const ids = (atual[k] ?? []).filter((id) => id !== eu);
    if (k === emoji && !tinha) ids.push(eu);
    if (ids.length) r[k] = ids;
  }
  return r;
}

/** para a tela: na ordem da lista, só as que têm alguém */
export function reacoesParaWire(r: Reacoes): { emoji: Reacao; quem: string[] }[] {
  return TODAS_REACOES.flatMap((k) => (r[k]?.length ? [{ emoji: k, quem: r[k]! }] : []));
}

type MsgAcao = { autorTipo: string; autorId: string; createdAt: Date | string; apagadaEm?: Date | string | null; texto?: string; enquete?: unknown; anexos?: unknown };
const idade = (m: MsgAcao, agora: number) => agora - new Date(m.createdAt).getTime();
const minhaDeTexto = (m: MsgAcao, eu: string) => m.autorTipo === "humano" && m.autorId === eu && !m.apagadaEm;

/** #998 (item 4): a enquete não se edita (o cartão não mudaria); no PDF, só a legenda — e só quando tem uma */
const temTextoParaEditar = (m: MsgAcao): boolean => !m.enquete && (!lerAnexos(m.anexos).length || !!legendaDe({ texto: m.texto ?? "", anexos: lerAnexos(m.anexos) }));

export const podeEditar = (m: MsgAcao, eu: string, agora = Date.now()): boolean => minhaDeTexto(m, eu) && temTextoParaEditar(m) && idade(m, agora) <= PRAZO_EDITAR_MS;
export const podeApagarParaTodos = (m: MsgAcao, eu: string, agora = Date.now()): boolean => minhaDeTexto(m, eu) && idade(m, agora) <= PRAZO_APAGAR_TODOS_MS;

/** o trecho da mensagem respondida (uma linha só) */
export const previaDaResposta = (texto: string): string => texto.replace(/\s+/g, " ").trim().slice(0, RESPOSTA_PREVIA_MAX);
/** #1026 (item 3): o trecho com a foto, se a mensagem tem (`anexos` como vêm do banco ou da tela) */
export function trechoDaMensagem(m: { texto: string; anexos?: unknown }): { texto: string; foto?: string } {
  const c = { texto: m.texto, anexos: lerAnexos(m.anexos) };
  const foto = primeiraFoto(c);
  return { texto: previaDaResposta(textoComFoto(c)), ...(foto ? { foto } : {}) };
}

/**
 * A lista das Mensagens (#978 PR 2, item 10): conversa arquivada some da lista — volta sozinha se chegar mensagem nova
 * (não lida). Conversa apagada para mim some até chegar mensagem depois do "apagar".
 */
export function escondidaNaLista(e: { arquivada?: boolean; naoLidas: number; apagadaAte?: Date | null; ultimaEm?: Date | null }): boolean {
  if (e.apagadaAte && (!e.ultimaEm || e.ultimaEm.getTime() <= e.apagadaAte.getTime())) return true;
  return !!e.arquivada && e.naoLidas === 0;
}

// ── na tela (Conversa)
type MsgTela = { id: string; autorAvatar?: string | null; salva?: boolean; reacoes?: { emoji: string; quem: string[] }[]; apagada?: boolean; texto: string; respondeA?: { id: string; autorId?: string; autorNome: string; texto: string; apagada?: boolean; foto?: string } | null };

/** a mensagem mudou (editada, apagada para todos, reação): troca pela nova. A foto que veio vazia no aviso fica a de antes;
 * quem respondia a uma mensagem que foi apagada passa a mostrar "Mensagem apagada" no trecho. */
export function trocarMensagem<M extends MsgTela>(lista: readonly M[], nova: M): M[] {
  return lista.map((m) => {
    // #991 PR 2 (item 7): o aviso ao vivo não diz se EU salvei — fica o que a tela já sabia
    if (m.id === nova.id) return { ...nova, autorAvatar: nova.autorAvatar ?? m.autorAvatar ?? null, ...(nova.salva === undefined && m.salva ? { salva: true } : {}) };
    if (nova.apagada && m.respondeA?.id === nova.id && !m.respondeA.apagada) return { ...m, respondeA: { ...m.respondeA, texto: TEXTO_APAGADA, apagada: true, foto: undefined } };
    return m;
  });
}

/** a minha reação nesta mensagem (null = nenhuma) */
export const minhaReacao = (m: { reacoes?: { emoji: string; quem: string[] }[] }, eu: string): string | null => m.reacoes?.find((r) => r.quem.includes(eu))?.emoji ?? null;
/** #998 PR 2 (item 15): a minha reação passa a ser esta (null = nenhuma) — repetir não muda nada (não é um liga/desliga) */
export function porMinhaReacao<M extends MsgTela>(m: M, emoji: string | null, eu: string): M {
  const atual = minhaReacao(m, eu);
  if (atual === emoji) return m;
  return reagirNaTela(m, emoji ?? atual!, eu);
}

/** eu reajo na tela, antes de o servidor responder (otimista) */
export function reagirNaTela<M extends MsgTela>(m: M, emoji: Reacao, eu: string): M {
  const atual: Reacoes = {};
  for (const r of m.reacoes ?? []) if (ehReacao(r.emoji)) atual[r.emoji] = r.quem;
  const r = reacoesParaWire(alternarReacao(atual, emoji, eu));
  return { ...m, reacoes: r.length ? r : undefined };
}

/** a partir daqui o contador aparece em cima do campo */
export const CONTADOR_A_PARTIR = 3500;
/** o aviso quando passa do limite */
export const textoLimite = (max = MAX_TEXTO_MENSAGEM): string => `Máximo de ${max.toLocaleString("pt-BR")} caracteres. Divida em duas mensagens.`;
