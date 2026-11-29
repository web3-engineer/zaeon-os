/**
 * components/estudo/estilo — a linguagem visual da sala do estudo (a da prévia /zz-estudo, aprovada pelo dono):
 * papel azul técnico do blueprint, traço ciano, âmbar no que está escolhido. Space Grotesk na interface,
 * JetBrains Mono só nos nomes de arquivo.
 */
import { FileText, Workflow, Presentation, Code2, Image as ImageIcon } from "lucide-react";
import type { TipoArquivo } from "@/lib/estudo/tipos";

export const C = {
  fundo: "#0a2540", folha: "#0d3156", fio: "rgba(127,224,255,.32)", traco: "#7fe0ff", tinta: "#e8f6ff", suave: "rgba(232,246,255,.62)",
  apagado: "rgba(232,246,255,.38)", ambar: "#ffd36b", verde: "#7dffb0", coral: "#ff6b7a", linha: "rgba(127,224,255,.14)",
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
