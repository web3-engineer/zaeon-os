/**
 * lib/mensagens/sequencia.ts — as mensagens seguidas da mesma pessoa viram um BLOCO (#988, ideia 7). PURO.
 * Antes cada bolha tinha o "rabinho" no canto; agora só a primeira do bloco tem, e os cantos que se encostam ficam
 * menores (como no Telegram e no Messenger). Uma pausa longa (5 min) começa outro bloco.
 */
export const PAUSA_NOVO_BLOCO_MS = 5 * 60_000;

type Msg = { id: string; autorId: string; autorTipo: string; createdAt: string };

/** a mensagem `b` continua o bloco de `a`? (mesma pessoa, nenhuma é aviso do sistema, sem pausa longa) */
export function continuaBloco(a: Msg | undefined, b: Msg | undefined): boolean {
  if (!a || !b) return false;
  if (a.autorTipo === "sistema" || b.autorTipo === "sistema") return false;
  if (a.autorId !== b.autorId || a.autorTipo !== b.autorTipo) return false;
  return Math.abs(new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()) < PAUSA_NOVO_BLOCO_MS;
}

export type PosicaoNoBloco = "sozinha" | "primeira" | "meio" | "ultima";

export function posicaoNoBloco(primeira: boolean, ultima: boolean): PosicaoNoBloco {
  if (primeira && ultima) return "sozinha";
  if (primeira) return "primeira";
  if (ultima) return "ultima";
  return "meio";
}

/**
 * os cantos da bolha: o lado de quem fala fica "colado" onde encosta na vizinha; a primeira guarda o rabinho embaixo.
 * As classes estão escritas por inteiro de propósito: o Tailwind só gera a classe que acha escrita no código.
 */
const CANTOS: Record<PosicaoNoBloco, { minha: string; outra: string }> = {
  sozinha: { minha: "rounded-br-md", outra: "rounded-bl-md" },
  primeira: { minha: "rounded-br-md", outra: "rounded-bl-md" },
  meio: { minha: "rounded-r-md", outra: "rounded-l-md" },
  ultima: { minha: "rounded-tr-md", outra: "rounded-tl-md" },
};
export function cantosDaBolha(pos: PosicaoNoBloco, minha: boolean): string {
  return CANTOS[pos][minha ? "minha" : "outra"];
}
