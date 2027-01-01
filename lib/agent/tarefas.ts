/**
 * A LISTA DE PASSOS DO TURNO (PURO): o que o agente já fez e o que está fazendo agora, tirado dos eventos de
 * progresso que o servidor já manda (lib/agent/progresso). Os eventos de modelo e de prévia não são passos.
 * E O USO DA CONVERSA: uma estimativa de quanto do que a IA consegue ler de uma vez a conversa já ocupa.
 */
import { FASE_MODELO, FASE_PREVIA, type Progresso } from "./progresso";

export type Passo = { rotulo: string; estado: "feito" | "fazendo" };
export const MAX_PASSOS = 12;

/** os passos na ordem em que chegaram; o mesmo rótulo seguido conta uma vez; o último está em curso até `terminou` */
export function listaDePassos(eventos: readonly Progresso[], terminou = false): Passo[] {
  const rotulos: string[] = [];
  for (const e of eventos) {
    if (e.fase === FASE_MODELO || e.fase === FASE_PREVIA) continue;
    const r = e.rotulo.replace(/\s+/g, " ").trim();
    if (r && rotulos[rotulos.length - 1] !== r) rotulos.push(r);
  }
  const ultimos = rotulos.slice(-MAX_PASSOS);
  return ultimos.map((rotulo, i) => ({ rotulo, estado: !terminou && i === ultimos.length - 1 ? "fazendo" : "feito" }));
}

/**
 * A mesma lista para quem recebe só o rótulo da fase, um de cada vez (o chat principal): o passo novo entra em curso e
 * os anteriores ficam feitos; rótulo vazio ou igual ao passo em curso não muda nada. Não altera a lista recebida.
 */
export function comPassoNovo(passos: readonly Passo[] | undefined, rotulo: unknown): Passo[] {
  const atual = passos ?? [], r = String(rotulo ?? "").replace(/\s+/g, " ").trim();
  if (!r || atual[atual.length - 1]?.rotulo === r) return [...atual];
  return [...atual.map((p) => ({ rotulo: p.rotulo, estado: "feito" as const })), { rotulo: r, estado: "fazendo" as const }].slice(-MAX_PASSOS);
}
/** o turno acabou: nenhum passo fica em curso */
export const passosTerminados = (passos: readonly Passo[] | undefined): Passo[] | undefined => (passos?.length ? passos.map((p) => ({ rotulo: p.rotulo, estado: "feito" as const })) : undefined);
/** depois de pronta, a lista só fica junto da resposta que passou por vários passos (uma resposta direta não ganha linha a mais) */
export const MIN_PASSOS_PARA_FICAR = 3;
export const ficaComAResposta = (passos: readonly Passo[] | undefined, andando: boolean): boolean => (passos?.length ?? 0) >= (andando ? 2 : MIN_PASSOS_PARA_FICAR);

/** quantas mensagens da conversa a IA relê a cada turno (lib/ai/history: o teto de turnos) */
export const JANELA_DE_MENSAGENS = 20;
/** teto de letras que cabe com folga no menor modelo da casa (cerca de 24 mil tokens, a 4 letras por token) */
export const JANELA_DE_LETRAS = 96_000;
export type Uso = { parte: number; nivel: "folga" | "cheia" | "estourada"; mensagensForaDaVista: number };

/**
 * Estimativa por letras (não é contagem de tokens): olha as últimas `JANELA_DE_MENSAGENS` mensagens, que é o que
 * vai para o modelo, e diz quanto do teto elas ocupam. As mensagens mais antigas que isso a IA já não relê.
 */
export function usoDaConversa(textos: readonly string[], janelaLetras = JANELA_DE_LETRAS): Uso {
  const vistas = textos.slice(-JANELA_DE_MENSAGENS);
  const letras = vistas.reduce((s, t) => s + (t?.length ?? 0), 0);
  const parte = Math.min(1, Math.round((letras / janelaLetras) * 100) / 100);
  return { parte, nivel: parte >= 0.9 ? "estourada" : parte >= 0.6 ? "cheia" : "folga", mensagensForaDaVista: Math.max(0, textos.length - vistas.length) };
}

/** o recado que o chat mostra, ou null quando há folga e nada ficou de fora */
export function recadoDoUso(u: Uso): string | null {
  const fora = u.mensagensForaDaVista ? `As ${u.mensagensForaDaVista} mensagens mais antigas já não são relidas.` : "";
  if (u.nivel === "estourada") return `Esta conversa está no limite do que a IA lê de uma vez. ${fora} Uma conversa nova responde melhor.`.replace(/\s+/g, " ");
  if (u.nivel === "cheia") return `Esta conversa já ocupa ${Math.round(u.parte * 100)}% do que a IA lê de uma vez. ${fora}`.trim();
  return fora || null;
}
