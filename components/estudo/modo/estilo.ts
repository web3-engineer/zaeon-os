/** components/estudo/modo/estilo — o movimento da vista "Estudar": as peças do anel que chegam e saem, e os cards do feed.
 *  Quem pede menos movimento vê tudo já no lugar. */
import { C } from "../estilo";

/** as cores das fases (dez/2026, aprovadas pelo dono): começo ciano → objetivo âmbar; com mais módulos, repetem. A skin da pessoa troca as quatro */
const FASES = ["#7fe0ff", "#8a7cff", "#e55fbe", "#ffbe5c"].map((c, i) => `var(--z-fase-${i + 1}, ${c})`);
export const corDaFase = (i: number): string => FASES[i % FASES.length]!;

export const TEMPO = { sai: 480, card: 760, volta: 620, respira: 3600 };

export const CSS_MODO = `
.z-anel { transition: visibility 0s; }
.z-anel[data-cena="fora"] { visibility: hidden; pointer-events: none; transition-delay: .7s; }
.z-peca, .z-miolo { transform-box: view-box; transform-origin: center; }
.z-peca { transition: transform .95s cubic-bezier(.2,.9,.25,1.12), opacity .5s; transition-delay: calc(var(--i) * 55ms); }
.z-miolo { transition: opacity .6s, transform .6s; }
.z-anel[data-cena="fora"] .z-peca { transform: translate(var(--dx), var(--dy)) rotate(var(--giro)); opacity: 0; transition: transform .7s cubic-bezier(.5,0,.75,0), opacity .5s; transition-delay: calc(var(--i) * 8ms); }
.z-anel[data-cena="fora"] .z-peca[data-fica] { transform: none; transition: opacity .2s .38s; }
.z-anel[data-cena="fora"] .z-miolo { opacity: 0; transform: scale(.86); transition-duration: .3s; }
.z-licao { cursor: pointer; outline: none; }
.z-licao > g { transition: transform .3s; }
.z-licao:hover > g, .z-licao:focus-visible > g { transform: translate(var(--hx), var(--hy)); }
.z-licao .z-vidro, .z-licao .z-filete { transition: stroke-opacity .25s, stroke-width .25s; }
.z-licao:hover .z-vidro, .z-licao:focus-visible .z-vidro { stroke-width: 1.6; stroke-opacity: 1; }
.z-licao:hover .z-filete, .z-licao:focus-visible .z-filete { stroke-width: 3; stroke-opacity: 1; }
.z-licao:focus-visible .z-vidro { stroke-width: 2.4; }
.z-play { cursor: pointer; outline: none; }
.z-play .z-disco { transform-box: fill-box; transform-origin: center; transition: transform .3s; }
.z-play:hover .z-disco, .z-play:focus-visible .z-disco { transform: scale(1.1); }
.z-play:focus-visible .z-disco { stroke-width: 3; }
.z-passo { outline: none; scroll-margin-top: 96px; }
.z-passo::before { content: ""; position: absolute; left: 18px; right: 18px; top: -1px; height: 2px; background: var(--cor); transform-origin: left; transform: scaleX(0); opacity: .9; }
.z-passo[data-agora]::before { transform: scaleX(1); }
.z-passo[data-agora] { border-color: color-mix(in srgb, var(--cor) 55%, transparent); }
.z-fatia { transition: fill-opacity .9s ease; }
.z-lugar { transition: right .35s cubic-bezier(.22,1,.36,1); }
.z-opcao:not([aria-disabled]):hover { background: ${C.linha}; }
@media (prefers-reduced-motion: no-preference) {
  .z-passo { animation: z-passo .6s cubic-bezier(.22,1,.36,1) both; transition: border-color .6s; }
  .z-passo::before { transition: transform .9s .25s cubic-bezier(.22,1,.36,1); }
  .z-passo[data-agora]::before { animation: z-traco .9s .25s cubic-bezier(.22,1,.36,1) both; }
  .z-fundo-gira { transform-box: view-box; transform-origin: center; animation: z-gira 260s linear infinite; }
  .z-play .z-onda { transform-box: fill-box; transform-origin: center; animation: z-onda 2.6s ease-out infinite; }
}
/* a conquista: a peça da lição acende com uma onda, o ✓ se desenha e o aro do progresso anda */
.z-aro { transition: stroke-dashoffset 1.5s .45s cubic-bezier(.3,.8,.3,1); }
.z-visto { stroke-dasharray: 1; }
@media (prefers-reduced-motion: no-preference) {
  .z-acende { transform-box: fill-box; transform-origin: center; animation: z-acende 1.1s .15s cubic-bezier(.2,.9,.3,1.2) both; }
  .z-brilho { transform-box: view-box; transform-origin: center; animation: z-brilho 1.5s .25s ease-out both; }
  .z-visto { animation: z-visto .55s .55s ease-out both; }
  .z-anel[data-tudo] .z-acesa { animation: z-acesa 1s calc(var(--i) * 70ms) ease-in-out 2; }
  .z-recado { animation: z-passo .6s .3s cubic-bezier(.22,1,.36,1) both; }
  .z-certo { animation: z-certo .55s cubic-bezier(.2,.9,.3,1.4); }
  .z-errou { animation: z-errou .42s ease-in-out; }
  .z-sinal-acerto { animation: z-sinal-acerto 1s ease-out; }
  .z-sinal-erro { animation: z-errou .42s ease-in-out; }
}
@keyframes z-acende { 0% { filter: brightness(1); transform: scale(1); } 40% { filter: brightness(1.75); transform: scale(1.09); } 100% { filter: brightness(1); transform: scale(1); } }
@keyframes z-brilho { from { opacity: .95; transform: scale(1); } to { opacity: 0; transform: scale(1.16); } }
@keyframes z-visto { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes z-acesa { 50% { filter: brightness(1.7); } }
@keyframes z-certo { 40% { transform: scale(1.025); } }
@keyframes z-errou { 20% { transform: translateX(-7px); } 45% { transform: translateX(6px); } 70% { transform: translateX(-4px); } 88% { transform: translateX(2px); } }
@keyframes z-sinal-acerto { 30% { transform: scale(1.12); filter: brightness(1.5); } }
.z-pausado .z-fundo-gira, .z-pausado .z-onda { animation-play-state: paused; }
@keyframes z-passo { from { opacity: 0; transform: translateY(26px) scale(.985); filter: blur(7px); } to { opacity: 1; transform: none; filter: none; } }
@keyframes z-traco { from { transform: scaleX(0); } to { transform: scaleX(1); } }
@keyframes z-onda { from { transform: scale(1); opacity: .7; } to { transform: scale(1.55); opacity: 0; } }
@media (prefers-reduced-motion: reduce) {
  .z-peca, .z-miolo, .z-anel, .z-licao > g, .z-fatia, .z-lugar, .z-aro { transition: none !important; transition-delay: 0s !important; }
  .z-anel[data-cena="fora"] .z-peca { transform: none; }
}
`;

export const menosMovimento = (): boolean => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
