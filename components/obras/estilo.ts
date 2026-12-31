/**
 * components/obras/estilo.ts — as cores e o CSS da Biblioteca (o livro em pé, a prateleira, o cérebro).
 * O livro 3D é CSS puro (seis faces de um paralelepípedo), o mesmo desenho da biblioteca da Escola de Anúbis,
 * reescrito para a Zaeon: prateleira de vidro escuro, sem madeira.
 */
import type { Sustento } from "@/lib/obras/grafo";

export const COR_SUSTENTO: Record<Sustento, string> = { conferida: "#5eead4", citada: "#fbbf24", contestada: "#fb7185", solta: "#8f8fb3" };
export const T = { fundo: "#06060e", tinta: "#ececf6", suave: "#a3a3c2", fraca: "#6f6f8f", linha: "rgba(255,255,255,0.10)", violeta: "#8b5cf6", ciano: "#22d3ee" } as const;
export const SERIFA = "'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif";

export const CSS_OBRAS = `
.ob-cena{perspective:900px;display:inline-block;filter:drop-shadow(0 18px 14px rgba(0,0,0,.55))}
.ob-livro{--w:clamp(74px,19vw,104px);--h:calc(var(--w)*1.42);--d:28px;position:relative;display:block;width:var(--w);height:var(--h);
  transform-style:preserve-3d;transform:rotateY(26deg);transition:transform .45s cubic-bezier(.2,.7,.2,1);cursor:pointer;border:0;padding:0;background:none;color:inherit;font:inherit}
.ob-livro:hover,.ob-livro:focus-visible,.ob-livro[aria-pressed="true"]{transform:rotateY(4deg) translateY(-10px)}
.ob-livro:focus-visible{outline:none}
.ob-livro:focus-visible .ob-frente{box-shadow:0 0 0 2px #fff, inset 0 0 0 1px rgba(255,255,255,.25)}
.ob-livro[aria-pressed="true"] .ob-frente{box-shadow:0 0 0 2px var(--marca,#5eead4), 0 0 26px -4px var(--marca,#5eead4)}
.ob-face{position:absolute;inset:0;backface-visibility:hidden}
.ob-frente{transform:translateZ(calc(var(--d)/2));border-radius:2px 5px 5px 2px;overflow:hidden;
  background:linear-gradient(100deg,rgba(0,0,0,.42) 0,rgba(255,255,255,.10) 5%,rgba(0,0,0,.05) 9%,transparent 16%),linear-gradient(160deg,rgba(255,255,255,.14),transparent 45%),var(--cor);
  box-shadow:inset 0 0 0 1px rgba(255,255,255,.10)}
.ob-costas{transform:rotateY(180deg) translateZ(calc(var(--d)/2));background:var(--cor);filter:brightness(.6);border-radius:5px 2px 2px 5px}
.ob-lombada{left:calc(50% - var(--d)/2);width:var(--d);transform:rotateY(-90deg) translateZ(calc(var(--w)/2));
  background:linear-gradient(90deg,rgba(0,0,0,.35),rgba(255,255,255,.10) 45%,rgba(0,0,0,.30)),var(--cor);display:grid;place-items:center;overflow:hidden}
.ob-lombada span{writing-mode:vertical-rl;transform:rotate(180deg);font-size:9px;letter-spacing:.04em;color:rgba(255,255,255,.82);white-space:nowrap;max-height:92%;overflow:hidden;text-overflow:ellipsis}
.ob-folhas{left:calc(50% - var(--d)/2);width:var(--d);transform:rotateY(90deg) translateZ(calc(var(--w)/2 - 2px));top:3px;bottom:3px;
  background:repeating-linear-gradient(90deg,#e9e4d6 0 1px,#cfc8b6 1px 2px)}
.ob-capa{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;padding:12% 11% 17% 15%;text-align:left;overflow-wrap:anywhere}
.ob-capa b{font-weight:600;font-size:clamp(10px,2.6vw,12.5px);line-height:1.18;color:#f6f2e7;display:-webkit-box;-webkit-line-clamp:5;-webkit-box-orient:vertical;overflow:hidden;text-wrap:balance}
.ob-capa small{font-size:9px;line-height:1.25;color:rgba(246,242,231,.72);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.ob-capa img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.ob-fita{position:absolute;top:-2px;right:14%;width:9px;background:linear-gradient(#f43f5e,#be123c);clip-path:polygon(0 0,100% 0,100% 100%,50% calc(100% - 5px),0 100%);transform:translateZ(calc(var(--d)/2 + 1px))}
.ob-selo{position:absolute;left:15%;bottom:5%;display:flex;gap:3px;transform:translateZ(calc(var(--d)/2 + 1px))}
.ob-selo i{width:6px;height:6px;border-radius:50%;box-shadow:0 0 6px currentColor;background:currentColor}
.ob-prateleira{position:relative;display:flex;flex-wrap:wrap;align-items:flex-end;gap:clamp(14px,3.2vw,30px);padding:26px clamp(14px,3vw,28px) 0;min-height:calc(clamp(74px,19vw,104px)*1.42 + 26px)}
.ob-prateleira::after{content:"";position:absolute;left:0;right:0;bottom:-12px;height:12px;border-radius:3px;
  background:linear-gradient(180deg,rgba(255,255,255,.22),rgba(255,255,255,.05) 30%,rgba(10,10,24,.9));box-shadow:0 14px 22px -8px rgba(0,0,0,.8),inset 0 1px 0 rgba(255,255,255,.35)}
.ob-grade{display:grid;gap:16px;grid-template-columns:minmax(0,1fr);align-items:start}
@media (min-width:1000px){.ob-grade.ob-com-painel{grid-template-columns:minmax(0,1fr) 360px}}
.ob-neuronio{cursor:pointer;transition:opacity .25s}
.ob-neuronio:focus,.ob-neuronio:focus-visible,.ob-lombadinha:focus{outline:none}
.ob-neuronio:focus-visible circle:last-child{stroke:#fff;stroke-width:1.5}
.ob-lombadinha{cursor:pointer}
.ob-lombadinha:focus-visible{outline:none}
.ob-lombadinha:focus-visible rect{stroke:#fff;stroke-width:1.5}
@media (prefers-reduced-motion:no-preference){
  .ob-axonio-vivo{stroke-dasharray:3 7;animation:ob-corre 1.1s linear infinite}
  .ob-respira{animation:ob-respira 3.6s ease-in-out infinite;transform-box:fill-box;transform-origin:center}
  .ob-dispara{animation:ob-dispara 9s ease-in-out infinite;transform-box:fill-box;transform-origin:center}
  @keyframes ob-dispara{0%,86%,100%{transform:scale(1)}92%{transform:scale(1.9)}}
  @keyframes ob-corre{to{stroke-dashoffset:-20}}
  @keyframes ob-respira{50%{opacity:.25;transform:scale(1.35)}}
}
@media (hover:none){.ob-livro{transform:rotateY(18deg)}}
@media (prefers-reduced-motion:reduce){.ob-livro{transition:none}}
@media (forced-colors:active){.ob-frente,.ob-lombada,.ob-costas{forced-color-adjust:none}}
`;
