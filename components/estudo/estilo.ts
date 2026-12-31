/**
 * components/estudo/estilo — a linguagem visual da sala do estudo (a da prévia /zz-estudo, aprovada pelo dono):
 * papel azul técnico do blueprint, traço ciano, âmbar no que está escolhido. Space Grotesk na interface,
 * JetBrains Mono só nos nomes de arquivo.
 */
import { FileText, Workflow, Presentation, Code2, Image as ImageIcon } from "lucide-react";
import type { TipoArquivo } from "@/lib/estudo/tipos";

/** as cores do ESCURO (o desenho aprovado). São também a reserva das variáveis do tema: fora da sala, ou com o app no
 *  escuro, valem estas. */
export const ESCURO = {
  fundo: "#0a2540", folha: "#0d3156", fio: "rgba(127,224,255,.32)", traco: "#7fe0ff", tinta: "#e8f6ff", suave: "rgba(232,246,255,.62)",
  // `apagado` é TEXTO (dicas, autor, vazios): .55 dá 5,2:1 no fundo e 4,7:1 no papel (WCAG 1.4.3 pede 4,5:1).
  // Com .38 eram 3,2:1 e 3,0:1 (#896, item 02). Os fios e linhas são `fio`/`linha`, que continuam finos.
  apagado: "rgba(232,246,255,.55)", ambar: "#ffd36b", verde: "#7dffb0", coral: "#ff6b7a", linha: "rgba(127,224,255,.14)",
  // #947 PR 2: âmbar como TEXTO (no claro ele escurece; o de fundo de botão continua claro), a grade do papel, o fundo
  // do que está escolhido e a sombra/véu escuro
  ambarTexto: "#ffd36b", grade: "rgba(127,224,255,.045)", realce: "#1d5a86", sobra: "rgba(5,15,30,.6)",
  // o texto do botão coral (Apagar): escuro no escuro; no claro o coral escurece e o texto fica branco
  sobreCoral: "#0a2540",
} as const;

type Cor = keyof typeof ESCURO;
const VAR: Record<Cor, string> = {
  fundo: "--z-fundo", folha: "--z-folha", fio: "--z-fio", traco: "--z-traco", tinta: "--z-tinta", suave: "--z-suave",
  apagado: "--z-apagado", ambar: "--z-ambar", verde: "--z-verde", coral: "--z-coral", linha: "--z-linha",
  ambarTexto: "--z-ambar-texto", grade: "--z-grade", realce: "--z-realce", sobra: "--z-sobra", sobreCoral: "--z-sobre-coral",
};

/**
 * #947 PR 2: a paleta da sala segue o TEMA. Cada cor é `var(--z-…, <a do escuro>)`: dentro de `.z-tema` com o app no
 * claro, as variáveis (app/globals.css) trocam a cor; no escuro, ou fora da sala, vale a reserva — o escuro de sempre.
 * `sobre` é o texto EM CIMA do âmbar/coral (botões): escuro nos dois temas.
 */
export const C = {
  ...(Object.fromEntries((Object.keys(ESCURO) as Cor[]).map((k) => [k, `var(${VAR[k]}, ${ESCURO[k]})`])) as Record<Cor, string>),
  sobre: "#0a2540",
};
/** uma cor da paleta translúcida: segue o tema e a skin (uma `rgba` escrita à mão não seguiria) */
export const tom = (cor: string, porcento: number): string => `color-mix(in srgb, ${cor} ${porcento}%, transparent)`;
export const LETRA = "var(--font-space), 'Space Grotesk', system-ui, sans-serif";
export const MONO = "var(--font-code), 'JetBrains Mono', ui-monospace, monospace";

export const ICONE: Record<TipoArquivo, typeof FileText> = { texto: FileText, diagrama: Workflow, aula: Presentation, codigo: Code2, imagem: ImageIcon, documento: FileText };
export const hora = (t: number) => new Date(t).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

/** os fios da árvore (esquema técnico), o papel quadriculado, o carimbo de "salvo", o foco visível e o menu do nó */
export const CSS = `
/* TELAS ENORMES (monitor 4K sem escala do sistema, TV ligada num computador): a sala inteira cresce junto, em degraus, com a
   referência de 1920×1080. Sem isso só o anel (que é desenho) crescia e as colunas, os textos e as janelas ficavam do
   tamanho de formiga. Quem mede a tela por código divide pela escala (lib/estudo/telaGrande). */
.z-sala { --z-vh: 1vh; }
@media (min-width: 2200px) and (min-height: 1200px) { .z-sala { zoom: 1.2; --z-vh: calc(1vh / 1.2); } }
@media (min-width: 2500px) and (min-height: 1380px) { .z-sala { zoom: 1.33; --z-vh: calc(1vh / 1.33); } }
@media (min-width: 3000px) and (min-height: 1650px) { .z-sala { zoom: 1.6; --z-vh: calc(1vh / 1.6); } }
@media (min-width: 3700px) and (min-height: 2050px) { .z-sala { zoom: 2; --z-vh: calc(1vh / 2); } }
/* os fios da árvore: o trilho de base (fino, apagado; liga também os arquivos) e, por cima, o fio de circuito de cada nó
   (FioCircuito): tronco até a linha, cotovelo chanfrado, o tronco que segue e as faíscas. --z-meio = meio da linha. */
.z-fios { border-left: 1px solid ${C.linha}; --z-meio: 14px; --z-trilho: path("M0 0 L0 9 L5.6 14.6 L12 14.6"); }
.z-fio > * { position: absolute; pointer-events: none; }
.z-tronco { left: -14px; top: 0; height: calc(var(--z-meio) - 5px); }
.z-cotovelo { left: -14px; top: calc(var(--z-meio) - 5px); overflow: visible; }
.z-segue { left: -14px; top: calc(var(--z-meio) - 5px); bottom: 0; }
/* o fluxograma nas cores da sala (o desenho do mermaid sai em papel branco); o que já traz cor própria fica como veio */
.z-sala [data-diagrama="flowchart"] > [data-diagrama-svg]:not(:has(.node [style*="fill"])) { background: transparent; border-color: ${C.linha}; }
.z-sala [data-diagrama="flowchart"] > [data-diagrama-svg]:not(:has(.node [style*="fill"])) :is(.node, .cluster) :is(rect, polygon, circle, path) { fill: ${C.folha} !important; stroke: ${C.traco} !important; }
.z-sala [data-diagrama="flowchart"] > [data-diagrama-svg]:not(:has(.node [style*="fill"])) :is(.nodeLabel, .edgeLabel, .cluster-label, .label, text, tspan, p, span) { color: ${C.tinta} !important; fill: ${C.tinta} !important; background-color: transparent !important; }
.z-sala [data-diagrama="flowchart"] > [data-diagrama-svg]:not(:has(.node [style*="fill"])) .edgeLabel :is(p, rect) { background-color: ${C.fundo} !important; fill: ${C.fundo} !important; opacity: 1 !important; }
.z-sala [data-diagrama="flowchart"] > [data-diagrama-svg]:not(:has(.node [style*="fill"])) .flowchart-link { stroke: ${C.traco} !important; }
.z-sala [data-diagrama="flowchart"] > [data-diagrama-svg]:not(:has(.node [style*="fill"])) .marker { fill: ${C.traco} !important; stroke: ${C.traco} !important; }
.z-faiscas { left: -13.3px; top: 0; width: 0; height: 0; }
.z-faisca { position: absolute; left: 0; top: 0; width: 3.4px; height: 3.4px; border-radius: 50%; background: currentColor;
  box-shadow: 0 0 4px 1px currentColor; offset-path: var(--z-trilho); offset-rotate: 0deg; offset-distance: 0%; opacity: 0; }
.z-gira { transform-box: fill-box; transform-origin: center; }
@keyframes z-acende { from { transform: scale(.6); opacity: .35; } }
@keyframes z-gira { to { transform: rotate(360deg); } }
@keyframes z-corre { 0% { offset-distance: 0%; opacity: 0; } 12% { opacity: 1; } 88% { opacity: 1; } 100% { offset-distance: 100%; opacity: 0; } }
@media (prefers-reduced-motion: no-preference) {
  .z-acende { animation: z-acende .8s cubic-bezier(.2,.9,.3,1.3) both; }
  .z-gira-agora { animation: z-gira 4s linear infinite; }
  .z-gira-inverso { animation-direction: reverse; }
  .z-faisca { animation: z-corre var(--z-dur, 3s) linear infinite; }
}
@media (prefers-reduced-motion: reduce) { .z-faiscas { display: none; } }
/* o MAPA do estudo: o que está sendo feito agora pulsa; o fio/relação dele corre */
@keyframes z-mapa-pulsa { 0%, 100% { opacity: .5; } 50% { opacity: 1; } }
@keyframes z-mapa-corre { to { stroke-dashoffset: -20; } }
.z-mapa-corre { stroke-dasharray: 4 6; }
@media (prefers-reduced-motion: no-preference) {
  .z-mapa-pulsa { animation: z-mapa-pulsa 1.6s ease-in-out infinite; }
  .z-mapa-corre { animation: z-mapa-corre 1s linear infinite; }
}
/* a linha do tempo de engrenagens: as FAÍSCAS correm pelo fio aceso (traço curto andando); some sem movimento */
@keyframes z-mapa-faisca { to { stroke-dashoffset: -48; } }
.z-mapa-faisca { stroke-dasharray: 2 22; opacity: 0; }
@media (prefers-reduced-motion: no-preference) {
  .z-mapa-faisca { opacity: 1; animation: z-mapa-faisca 2.4s linear infinite; }
  .z-mapa-faisca-rapida { animation-duration: 1.1s; }
}
.z-pausado .z-mapa-faisca { animation-play-state: paused; }
.z-mapa-no:focus-visible > :not(title) { outline: none; filter: drop-shadow(0 0 3px ${C.ambarTexto}); }
/* aba escondida: nada anda (useAnimacoesPausadas põe a classe no <html>) */
.z-pausado .z-gira, .z-pausado .z-faisca { animation-play-state: paused; }
.z-pausado .z-mapa-pulsa, .z-pausado .z-mapa-corre { animation-play-state: paused; }
/* fatia 2: a lição que a IA ainda está escrevendo fica apagada e a peça dela gira devagar (o texto não gira) */
@keyframes z-gerando { to { transform: rotate(360deg); } }
.z-gerando { opacity: .45; }
@media (prefers-reduced-motion: no-preference) {
  .z-gerando > :not(title):not(text) { transform-box: fill-box; transform-origin: center; animation: z-gerando 6s linear infinite; }
}
.z-pausado .z-gerando > * { animation-play-state: paused; }
/* os painéis da sala mudam de largura com uma transição curta (parada enquanto arrasta e com reduced-motion) */
.z-painel { transition: width .18s ease; }
.z-painel.z-arrastando { transition: none; }
/* a janelinha da Aura cresce e encolhe */
.z-aura { transition: width .28s cubic-bezier(.22,1,.36,1), height .28s cubic-bezier(.22,1,.36,1); }
@media (prefers-reduced-motion: reduce) { .z-painel, .z-aura { transition: none; } }
.z-papel {
  background-color: ${C.folha};
  background-image: linear-gradient(${C.grade} 1px, transparent 1px), linear-gradient(90deg, ${C.grade} 1px, transparent 1px);
  background-size: 24px 24px;
}
.z-foco:focus-visible { outline: 2px solid ${C.ambarTexto}; outline-offset: 1px; }
.z-foco:hover { background-color: ${C.linha}; }
/* a AÇÃO de criar/convidar (dez/2026): cheia, na cor do traço da sala (segue o tema e a skin), no lugar do âmbar */
.z-acao { background: ${C.traco}; color: ${C.fundo}; transition: filter .15s ease, transform .12s ease; }
.z-acao:hover:not(:disabled) { filter: brightness(1.08); }
.z-acao:active:not(:disabled) { transform: scale(.98); }
.z-acao:focus-visible { outline: 2px solid ${C.ambarTexto}; outline-offset: 2px; }
/* "Novo estudo" na lista: vidro com o traço da sala, o "+" numa pastilha cheia e uma linha dizendo para que serve */
.z-novo { position: relative; isolation: isolate; overflow: hidden; display: inline-flex; align-items: center; gap: 12px; text-align: left;
  padding: 8px 20px 8px 8px; border-radius: 16px; color: ${C.tinta};
  border: 1px solid color-mix(in srgb, ${C.traco} 50%, transparent);
  background: linear-gradient(135deg, color-mix(in srgb, ${C.traco} 24%, ${C.folha}), ${C.folha} 68%);
  box-shadow: inset 0 1px 0 color-mix(in srgb, #fff 16%, transparent), 0 10px 24px -16px ${C.traco};
  transition: transform .16s ease, box-shadow .2s ease, border-color .2s ease; }
.z-novo:hover:not(:disabled) { transform: translateY(-1px); border-color: ${C.traco}; box-shadow: inset 0 1px 0 color-mix(in srgb, #fff 16%, transparent), 0 14px 28px -14px ${C.traco}; }
.z-novo:active:not(:disabled) { transform: scale(.985); }
.z-novo:focus-visible { outline: 2px solid ${C.ambarTexto}; outline-offset: 2px; }
.z-novo:disabled { opacity: .45; }
.z-novo-mais { flex: none; display: grid; place-items: center; width: 38px; height: 38px; border-radius: 11px; background: ${C.traco}; color: ${C.fundo};
  transition: transform .3s cubic-bezier(.2,.9,.3,1.3); }
.z-novo::after { content: ""; position: absolute; inset: 0; z-index: -1; transform: translateX(-130%);
  background: linear-gradient(105deg, transparent 38%, color-mix(in srgb, #fff 20%, transparent) 50%, transparent 62%); }
@media (prefers-reduced-motion: no-preference) {
  .z-novo:hover:not(:disabled) .z-novo-mais { transform: rotate(90deg); }
  .z-novo:hover:not(:disabled)::after { transform: translateX(130%); transition: transform .7s ease; }
}
@media (prefers-reduced-motion: reduce) { .z-novo, .z-acao { transition: none; } .z-novo:hover:not(:disabled) { transform: none; } }
@media (hover: hover) {
  .z-linha .z-menu { opacity: 0; }
  .z-linha:hover .z-menu, .z-linha:focus-within .z-menu, .z-menu[aria-expanded="true"] { opacity: 1; }
}
/* toque (celular, tablet): alvos de 44 px (o tamanho do dedo; eram 40 até a revisão de celular de dez/2026) e letra de
   13 px, sem mudar o desenho (#896, itens 03 e 04). Os fios da árvore acompanham: --z-meio é metade da linha.
   No mouse, a árvore segue compacta (os ícones têm no mínimo 24 px, WCAG 2.5.8). */
@media (pointer: coarse) {
  .z-fios { --z-meio: 22px; --z-trilho: path("M0 0 L0 17 L5.6 22.6 L12 22.6"); }
  .z-alvo { min-height: 44px; }
  .z-icone { min-width: 44px; min-height: 44px; }
  /* #947: o "⋯" do estudo e o "×" do arquivo aberto, os que o dedo mais erra: 44 px (o tamanho do toque do iOS) */
  .z-icone.z-toque { min-width: 44px; min-height: 44px; }
  .z-sala .text-\\[12px\\], .z-sala .text-\\[12\\.5px\\] { font-size: 13px; }
}
/* #947: celular DEITADO (baixo e de toque): as barras de cima da sala (cabeçalho, passo, abas dos arquivos) usam alvos
   de 32 px (WCAG 2.5.8 pede 24) — com 40 px elas comiam ~315 dos 390 px da tela */
@media (max-height: 500px) and (pointer: coarse) {
  .z-barra-fina .z-alvo { min-height: 32px; }
  .z-barra-fina .z-icone { min-width: 32px; min-height: 32px; }
}
/* #930: barra de rolagem fina, na cor da Zaeon (no lugar da cinza do Windows) — dentro da sala e da lista */
.z-sala, .z-sala *, .z-rolagem, .z-rolagem * { scrollbar-width: thin; scrollbar-color: ${C.fio} transparent; }
.z-sala ::-webkit-scrollbar, .z-rolagem ::-webkit-scrollbar, .z-rolagem::-webkit-scrollbar { width: 8px; height: 8px; }
.z-sala ::-webkit-scrollbar-thumb, .z-rolagem ::-webkit-scrollbar-thumb, .z-rolagem::-webkit-scrollbar-thumb { background: ${C.fio}; border-radius: 4px; }
.z-sala ::-webkit-scrollbar-track, .z-rolagem ::-webkit-scrollbar-track, .z-rolagem::-webkit-scrollbar-track { background: transparent; }
/* arrastar só existe com mouse: no toque, a dica de arrastar some (mover é pelo menu do arquivo) */
@media (hover: none) { .z-so-mouse { display: none; } }
@media (prefers-reduced-motion: no-preference) {
  .z-carimbo { animation: z-carimbo 2.6s ease-out forwards; }
  @keyframes z-carimbo {
    0% { opacity: 0; transform: scale(1.8) rotate(-14deg); }
    12% { opacity: 1; transform: scale(1) rotate(-6deg); }
    80% { opacity: 1; transform: scale(1) rotate(-6deg); }
    100% { opacity: 0; transform: scale(1) rotate(-6deg); }
  }
  .z-ponto { animation: z-ponto 1s ease-in-out infinite; }
  @keyframes z-ponto { 0%, 100% { opacity: .25 } 50% { opacity: 1 } }
}
`;
