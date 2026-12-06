/** o rótulo, a cor e o prefixo do carimbo de cada tipo de card — os mesmos no canvas (BoardEstudos) e no fórum (ForumEstudos) */
import type { TipoCard } from "@/lib/estudos/board";

export const ROTULO: Record<TipoCard, string> = { estudo: "ESTUDO", percurso: "PERCURSO", confirmacao: "CONFIRMAÇÃO", especulacao: "ESPECULAÇÃO", nota: "NOTA", pergunta: "PERGUNTA", video: "VÍDEO" };
export const COR: Record<TipoCard, string> = { estudo: "#7fe0ff", percurso: "#ffd36b", confirmacao: "#7dffb0", especulacao: "#c9b6ff", nota: "#e8f6ff", pergunta: "#ff9ec7", video: "#ff8a8a" };
export const PREFIXO: Record<TipoCard, string> = { estudo: "E", percurso: "P", confirmacao: "C", especulacao: "S", nota: "N", pergunta: "Q", video: "V" };
export const AZUL = "#051c32";
