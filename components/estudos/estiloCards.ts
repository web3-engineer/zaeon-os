/** o rótulo, a cor e o prefixo do carimbo de cada tipo de card — os mesmos no canvas (BoardEstudos) e no fórum (ForumEstudos) */
import type { TipoCard } from "@/lib/estudos/board";

export const ROTULO: Record<TipoCard, string> = { estudo: "ESTUDO", percurso: "PERCURSO", confirmacao: "CONFIRMAÇÃO", especulacao: "ESPECULAÇÃO", nota: "NOTA", pergunta: "PERGUNTA", video: "VÍDEO" };
/** a cor de cada tipo no ESCURO (o desenho de sempre). #947 PR 2: `COR` lê a variável do tema, com esta de reserva */
export const COR_ESCURO: Record<TipoCard, string> = { estudo: "#7fe0ff", percurso: "#ffd36b", confirmacao: "#7dffb0", especulacao: "#c9b6ff", nota: "#e8f6ff", pergunta: "#ff9ec7", video: "#ff8a8a" };
export const COR = Object.fromEntries(Object.entries(COR_ESCURO).map(([k, v]) => [k, `var(--zc-${k}, ${v})`])) as Record<TipoCard, string>;

/** #947 PR 2: uma cor com transparência (no lugar do "#7fe0ff44", que não funciona com variável) */
export const alfa = (cor: string, pct: number) => `color-mix(in srgb, ${cor} ${pct}%, transparent)`;

/**
 * #947 PR 2: as cores da prancheta e do fórum seguem o tema. Cada uma é `var(--zb-…, <a do escuro>)`; o claro está em
 * app/globals.css (dentro de `.z-tema`, com o app no claro). No escuro, vale a reserva — igual a antes.
 */
const v = (nome: string, escuro: string) => `var(--zb-${nome}, ${escuro})`;
export const ZB = {
  azul: v("azul", "#051c32"), linha: v("linha", "rgba(155,230,255,.85)"), linhaFraca: v("linha-fraca", "rgba(42,155,205,.16)"),
  grade: v("grade", "rgba(65,160,200,.055)"), vinheta: v("vinheta", "rgba(1,10,24,.34)"), tinta: v("tinta", "#e8f6ff"),
  esp: v("esp", "rgba(201,182,255,.7)"), espForte: v("esp-forte", "rgba(201,182,255,.8)"), sombraLinha: v("sombra-linha", "rgba(0,10,25,.35)"),
  card: v("card", "linear-gradient(145deg, rgba(10,49,77,.98), rgba(4,27,48,.98))"), cardEsp: v("card-esp", "linear-gradient(145deg, rgba(28,35,72,.97), rgba(7,27,48,.97))"),
  sombraEstudo: v("sombra-estudo", "0 0 22px rgba(67,220,244,.18), 0 14px 32px rgba(0,8,20,.35), inset 0 1px rgba(255,255,255,.08)"),
  sombraCard: v("sombra-card", "0 12px 26px rgba(0,8,20,.3), inset 0 1px rgba(255,255,255,.06)"),
  fio: v("fio", "rgba(127,224,255,.25)"), fioForte: v("fio-forte", "rgba(127,224,255,.45)"), fioVerde: v("fio-verde", "rgba(125,255,176,.25)"),
  verde: v("verde", "#7dffb0"), progresso: v("progresso", "linear-gradient(90deg,#7fe0ff,#7dffb0)"),
  botaoBorda: v("botao-borda", "rgba(127,224,255,.35)"), botaoTexto: v("botao-texto", "rgba(232,246,255,.85)"), campoBorda: v("campo-borda", "rgba(127,224,255,.3)"),
};
/** o azul escuro do texto em cima do âmbar (botão principal): o mesmo nos dois temas */
export const SOBRE_AMBAR = "#051c32";
export const PREFIXO: Record<TipoCard, string> = { estudo: "E", percurso: "P", confirmacao: "C", especulacao: "S", nota: "N", pergunta: "Q", video: "V" };
export const AZUL = ZB.azul;
/** os botões da barra de cima ("board-tool"), iguais no canvas e no fórum. #926 PR 2: no fórum este CSS não entrava e o
 *  "Compartilhar" (que usa a classe) aparecia torto, com o ícone em cima do texto */
export const CSS_BARRA_BOARD = ".board-tool{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:36px;padding:6px 10px;border:1px solid var(--zb-tool-borda,rgba(125,211,252,.35));border-radius:9px;color:var(--zb-tool-texto,#dff7ff);background:var(--zb-tool-fundo,rgba(12,55,81,.55));white-space:nowrap}.board-tool:hover{background:var(--zb-tool-hover,rgba(37,135,166,.24))}.board-tool:focus-visible{outline:2px solid var(--zb-foco,#67e8f9);outline-offset:2px}.board-tool-primary{border-color:var(--zb-tool-primario-borda,rgba(103,232,249,.8));background:var(--zb-tool-primario,rgba(9,104,133,.45))}";
