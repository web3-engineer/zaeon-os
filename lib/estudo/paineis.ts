/**
 * lib/estudo/paineis.ts — os TRÊS TAMANHOS dos painéis da Sala de Estudo (computador, ≥ 768 px). PURO.
 * Árvore (esquerda) e Conversa (direita): minimizado · normal · expandido, por botões e pela borda arrastável; o
 * tamanho fica guardado por pessoa (localStorage, `usePaineisSala`). O MEIO (o arquivo aberto) nunca fica com menos
 * de MEIO_MIN: quando não cabe, quem está maior encolhe primeiro.
 */
export type Tamanho = "mini" | "normal" | "expandido";
export type Painel = "arvore" | "conversa";
/** `px` = a largura do ajuste fino (arrastou a borda); só vale no "normal" */
export type EstadoPainel = { tamanho: Tamanho; px?: number };
export type EstadoPaineis = Record<Painel, EstadoPainel>;

export const MINI_ARVORE = 56, NORMAL_ARVORE = 300, MINI_CONVERSA = 48, NORMAL_CONVERSA = 360;
export const MEIO_MIN = 320;
/** arrastou para menos que isso: vira mini */
export const LIMIAR_MINI = 140;
/** o passo das setas do teclado na borda */
export const PASSO_TECLADO = 16;
export const PADRAO: EstadoPaineis = { arvore: { tamanho: "normal" }, conversa: { tamanho: "normal" } };

export const MINI: Record<Painel, number> = { arvore: MINI_ARVORE, conversa: MINI_CONVERSA };
const NORMAL: Record<Painel, number> = { arvore: NORMAL_ARVORE, conversa: NORMAL_CONVERSA };
/** expandido: fração da sala, com um mínimo */
const EXPANDIDO: Record<Painel, { fracao: number; min: number }> = { arvore: { fracao: 0.45, min: 420 }, conversa: { fracao: 0.5, min: 480 } };

/** a largura que o painel QUER, sem olhar o outro nem o meio */
export function larguraDesejada(painel: Painel, e: EstadoPainel, sala: number): number {
  if (e.tamanho === "mini") return MINI[painel];
  if (e.tamanho === "expandido") return Math.round(Math.max(sala * EXPANDIDO[painel].fracao, EXPANDIDO[painel].min));
  return Math.round(e.px ?? NORMAL[painel]);
}

/**
 * as larguras de fato, com o meio garantido. `visivel` = o painel está na tela (a conversa fechada, ou a árvore na
 * sidebar, valem 0). Mini nunca encolhe; dos outros, o maior encolhe primeiro, até LIMIAR_MINI; se ainda faltar,
 * encolhem até a largura de mini. (Só com sala < 424 px o meio fica menor — e aí já é a tela de celular.)
 */
export function larguras(e: EstadoPaineis, sala: number, visivel: Record<Painel, boolean>): Record<Painel, number> {
  const w: Record<Painel, number> = {
    arvore: visivel.arvore ? larguraDesejada("arvore", e.arvore, sala) : 0,
    conversa: visivel.conversa ? larguraDesejada("conversa", e.conversa, sala) : 0,
  };
  let falta = w.arvore + w.conversa + MEIO_MIN - sala;
  const encolhiveis = (["arvore", "conversa"] as const).filter((p) => visivel[p] && e[p].tamanho !== "mini").sort((a, b) => w[b] - w[a]);
  for (const piso of [LIMIAR_MINI, 0]) {
    for (const p of encolhiveis) {
      if (falta <= 0) break;
      const tira = Math.min(falta, Math.max(0, w[p] - Math.max(piso, MINI[p])));
      w[p] -= tira; falta -= tira;
    }
  }
  return w;
}

/** soltou a borda em `px`: abaixo do limiar vira mini; senão, o normal com o ajuste fino (o meio garantido) */
export function soltarArraste(painel: Painel, px: number, sala: number, outro: number): EstadoPainel {
  if (px < LIMIAR_MINI) return { tamanho: "mini" };
  const max = Math.max(LIMIAR_MINI, sala - outro - MEIO_MIN);
  return { tamanho: "normal", px: Math.round(Math.min(px, max)) };
}

/** o que estava guardado (lixo vira o padrão) */
export function lerPaineis(bruto: string | null): EstadoPaineis {
  try {
    const v = JSON.parse(bruto ?? "null");
    const um = (x: unknown): EstadoPainel | null => {
      if (!x || typeof x !== "object") return null;
      const { tamanho, px } = x as { tamanho?: unknown; px?: unknown };
      if (tamanho !== "mini" && tamanho !== "normal" && tamanho !== "expandido") return null;
      return typeof px === "number" && Number.isFinite(px) && px >= LIMIAR_MINI && tamanho === "normal" ? { tamanho, px: Math.round(px) } : { tamanho };
    };
    return { arvore: um(v?.arvore) ?? PADRAO.arvore, conversa: um(v?.conversa) ?? PADRAO.conversa };
  } catch {
    return PADRAO;
  }
}
