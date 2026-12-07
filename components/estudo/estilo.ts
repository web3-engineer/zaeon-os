/**
 * components/estudo/estilo — a linguagem visual da sala do estudo (a da prévia /zz-estudo, aprovada pelo dono):
 * papel azul técnico do blueprint, traço ciano, âmbar no que está escolhido. Space Grotesk na interface,
 * JetBrains Mono só nos nomes de arquivo.
 */
import { FileText, Workflow, Presentation, Code2, Image as ImageIcon } from "lucide-react";
import type { TipoArquivo } from "@/lib/estudo/tipos";

export const C = {
  fundo: "#0a2540", folha: "#0d3156", fio: "rgba(127,224,255,.32)", traco: "#7fe0ff", tinta: "#e8f6ff", suave: "rgba(232,246,255,.62)",
  // `apagado` é TEXTO (dicas, autor, vazios): .55 dá 5,2:1 no fundo e 4,7:1 no papel (WCAG 1.4.3 pede 4,5:1).
  // Com .38 eram 3,2:1 e 3,0:1 (#896, item 02). Os fios e linhas são `fio`/`linha`, que continuam finos.
  apagado: "rgba(232,246,255,.55)", ambar: "#ffd36b", verde: "#7dffb0", coral: "#ff6b7a", linha: "rgba(127,224,255,.14)",
} as const;
export const LETRA = "var(--font-space), 'Space Grotesk', system-ui, sans-serif";
export const MONO = "var(--font-code), 'JetBrains Mono', ui-monospace, monospace";

export const ICONE: Record<TipoArquivo, typeof FileText> = { texto: FileText, diagrama: Workflow, aula: Presentation, codigo: Code2, imagem: ImageIcon, documento: FileText };
export const hora = (t: number) => new Date(t).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

/** os fios da árvore (esquema técnico), o papel quadriculado, o carimbo de "salvo", o foco visível e o menu do nó */
export const CSS = `
.z-fios { border-left: 1px solid ${C.fio}; }
.z-fios > .z-ramo::before, .z-fios > ul > .z-ramo::before { content: ""; position: absolute; left: -13px; top: 14px; width: 11px; border-top: 1px solid ${C.fio}; }
.z-papel {
  background-color: ${C.folha};
  background-image: linear-gradient(rgba(127,224,255,.045) 1px, transparent 1px), linear-gradient(90deg, rgba(127,224,255,.045) 1px, transparent 1px);
  background-size: 24px 24px;
}
.z-foco:focus-visible { outline: 2px solid ${C.ambar}; outline-offset: 1px; }
.z-foco:hover { background-color: rgba(127,224,255,.06); }
@media (hover: hover) {
  .z-linha .z-menu { opacity: 0; }
  .z-linha:hover .z-menu, .z-linha:focus-within .z-menu, .z-menu[aria-expanded="true"] { opacity: 1; }
}
/* toque (celular, tablet): alvos de 40 px e letra de 13 px, sem mudar o desenho (#896, itens 03 e 04).
   No mouse, a árvore segue compacta (os ícones têm no mínimo 24 px, WCAG 2.5.8). */
@media (pointer: coarse) {
  .z-alvo { min-height: 40px; }
  .z-icone { min-width: 40px; min-height: 40px; }
  .z-sala .text-\\[12px\\], .z-sala .text-\\[12\\.5px\\] { font-size: 13px; }
}
/* #930: barra de rolagem fina, na cor da Zaeon (no lugar da cinza do Windows) — dentro da sala e da lista */
.z-sala, .z-sala *, .z-rolagem, .z-rolagem * { scrollbar-width: thin; scrollbar-color: rgba(127,224,255,.35) transparent; }
.z-sala ::-webkit-scrollbar, .z-rolagem ::-webkit-scrollbar, .z-rolagem::-webkit-scrollbar { width: 8px; height: 8px; }
.z-sala ::-webkit-scrollbar-thumb, .z-rolagem ::-webkit-scrollbar-thumb, .z-rolagem::-webkit-scrollbar-thumb { background: rgba(127,224,255,.3); border-radius: 4px; }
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
