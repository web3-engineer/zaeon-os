/**
 * A escada da landing: os degraus que um estudo sobe, do tema ao estudo pronto. Os textos ficam nas traduções
 * (`landing.escada.<chave>`); aqui ficam a ordem, as peças abertas de cada degrau (nomes próprios, não se traduzem)
 * e os pilares conferidos por teste (lib/paridade/diagnostico) que sustentam o que o degrau afirma.
 */
export type Degrau = { chave: string; pecas: readonly string[]; pilares: readonly string[] };

export const DEGRAUS: readonly Degrau[] = [
  { chave: "d1", pecas: ["Qwen3 local", "Claude"], pilares: ["nucleo-do-agente"] },
  { chave: "d2", pecas: ["OpenAlex", "arXiv", "PubMed", "Crossref", "SearXNG", "opendataloader-pdf", "Tesseract", "pgvector"], pilares: ["busca-academica", "seguranca-da-rede"] },
  { chave: "d3", pecas: ["Claude", "Qwen3 local"], pilares: ["estudo-gerado", "verificacao-de-citacao"] },
  { chave: "d4", pecas: ["Three.js", "Wokwi Elements", "KaTeX", "Mermaid", "JSXGraph"], pilares: ["estudo-visual"] },
  { chave: "d5", pecas: ["React Flow", "Kokoro"], pilares: ["estudo-em-grupo"] },
  { chave: "d6", pecas: ["Python", "NumPy", "SymPy", "Matplotlib", "Tectonic"], pilares: ["escrita-academica", "conferencias-de-ciencia"] },
  { chave: "d7", pecas: ["Solana", "pgvector"], pilares: ["credencial-verificavel", "memoria"] },
];


/** o degrau seguinte na subida automática; do topo volta ao primeiro */
export function proximoDegrau(atual: number, total = DEGRAUS.length): number {
  return total > 0 ? (Math.max(0, atual) + 1) % total : 0;
}
