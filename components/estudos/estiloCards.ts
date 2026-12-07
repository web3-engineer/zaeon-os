/** o rótulo, a cor e o prefixo do carimbo de cada tipo de card — os mesmos no canvas (BoardEstudos) e no fórum (ForumEstudos) */
import type { TipoCard } from "@/lib/estudos/board";

export const ROTULO: Record<TipoCard, string> = { estudo: "ESTUDO", percurso: "PERCURSO", confirmacao: "CONFIRMAÇÃO", especulacao: "ESPECULAÇÃO", nota: "NOTA", pergunta: "PERGUNTA", video: "VÍDEO" };
export const COR: Record<TipoCard, string> = { estudo: "#7fe0ff", percurso: "#ffd36b", confirmacao: "#7dffb0", especulacao: "#c9b6ff", nota: "#e8f6ff", pergunta: "#ff9ec7", video: "#ff8a8a" };
export const PREFIXO: Record<TipoCard, string> = { estudo: "E", percurso: "P", confirmacao: "C", especulacao: "S", nota: "N", pergunta: "Q", video: "V" };
export const AZUL = "#051c32";
/** os botões da barra de cima ("board-tool"), iguais no canvas e no fórum. #926 PR 2: no fórum este CSS não entrava e o
 *  "Compartilhar" (que usa a classe) aparecia torto, com o ícone em cima do texto */
export const CSS_BARRA_BOARD = ".board-tool{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:36px;padding:6px 10px;border:1px solid rgba(125,211,252,.35);border-radius:9px;color:#dff7ff;background:rgba(12,55,81,.55);white-space:nowrap}.board-tool:hover{background:rgba(37,135,166,.24)}.board-tool:focus-visible{outline:2px solid #67e8f9;outline-offset:2px}.board-tool-primary{border-color:rgba(103,232,249,.8);background:rgba(9,104,133,.45)}";
