/**
 * components/coletivo/estilo — a FOLHA DE PAPEL do estudo coletivo (pedido do dono: branca, sem malha/grade no fundo,
 * minimalista). Tinta grafite, um azul de caneta pro que é ação, verde pro que foi aprovado, âmbar pro que pede atenção.
 */
export const P = {
  papel: "#ffffff",
  mesa: "#f6f5f1",
  tinta: "#1f2328",
  suave: "#5b636e",
  linha: "#e6e3dc",
  caneta: "#2459d6",
  verde: "#1f8a4c",
  ambar: "#b26a00",
  coral: "#c2410c",
} as const;
export const LETRA_P = "var(--font-space), 'Space Grotesk', system-ui, sans-serif";

/** a grade dos blocos: 3 colunas; no celular, uma coluna só */
export const CSS_COLETIVO = `
.zc-grade { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.zc-l1 { grid-column: span 1; } .zc-l2 { grid-column: span 2; } .zc-l3 { grid-column: span 3; }
@media (max-width: 720px) { .zc-grade { grid-template-columns: minmax(0, 1fr); } .zc-l2, .zc-l3 { grid-column: span 1; } }
.zc-sala { display: grid; grid-template-columns: 220px minmax(0, 1fr) 320px; }
@media (max-width: 1023px) { .zc-sala { grid-template-columns: minmax(0, 1fr); } }
@keyframes zc-pulso { 0%, 100% { box-shadow: 0 0 0 3px ${P.verde}; } 50% { box-shadow: 0 0 0 6px rgba(31,138,76,.35); } }
.zc-falando { animation: zc-pulso 1.2s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) { .zc-falando { animation: none; } }
.zc-foco:focus-visible { outline: 2px solid ${P.caneta}; outline-offset: 2px; }
/* a folha é SEMPRE clara: com o app no tema escuro, o markdown de sempre (dark:text-white) sumiria no papel */
.zc-claro { color-scheme: light; }
.zc-claro [class*="dark:text-white"], .zc-claro [class*="dark:text-slate"] { color: ${P.tinta} !important; }
.zc-claro [class*="dark:bg-white"], .zc-claro [class*="dark:bg-slate"] { background-color: transparent !important; }
`;

export const ROTULO_STATUS = {
  escondido: "à frente",
  liberado: "estudando",
  pronto_pro_teste: "pronto pro teste",
  aprovado: "aprovado",
  validado: "validado em grupo",
} as const;
