/**
 * A escada da landing: os degraus que um estudo sobe, do tema ao estudo pronto. Os textos ficam nas traduções
 * (`landing.escada.<chave>`); aqui ficam a ordem, as peças abertas de cada degrau (nomes próprios, não se traduzem)
 * e os pilares conferidos por teste (lib/paridade/diagnostico) que sustentam o que o degrau afirma.
 */
export type Degrau = { chave: string; pecas: readonly string[]; pilares: readonly string[] };

export const DEGRAUS: readonly Degrau[] = [
  { chave: "d1", pecas: ["Claude", "Qwen3 local"], pilares: ["nucleo-do-agente"] },
  { chave: "d2", pecas: ["OpenAlex", "arXiv", "PubMed", "Crossref", "SearXNG", "opendataloader-pdf", "Tesseract", "pgvector"], pilares: ["busca-academica", "verificacao-de-citacao", "seguranca-da-rede"] },
  { chave: "d3", pecas: ["Claude", "Qwen3 local", "React Flow"], pilares: ["estudo-gerado"] },
  { chave: "d4", pecas: ["Three.js", "Wokwi Elements", "KaTeX", "Mermaid", "JSXGraph"], pilares: ["estudo-visual"] },
  { chave: "d5", pecas: ["Python", "NumPy", "SymPy", "Matplotlib", "Tectonic"], pilares: ["estudo-gerado", "conferencias-de-ciencia"] },
  { chave: "d6", pecas: ["Kokoro", "Solana"], pilares: ["estudo-em-grupo", "credencial-verificavel"] },
  { chave: "d7", pecas: ["pgvector", "SKILL.md", "MCP"], pilares: ["memoria", "skills", "mcp"] },
];

export const PILARES_DA_ESCADA = ["evolui", "modular", "didatica"] as const;

/** o degrau seguinte na subida automática; do topo volta ao primeiro */
export function proximoDegrau(atual: number, total = DEGRAUS.length): number {
  return total > 0 ? (Math.max(0, atual) + 1) % total : 0;
}
