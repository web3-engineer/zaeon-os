import type { Metadata } from "next";

export const tituloZaeon = "Zaeon | Projetos reais, habilidades verificáveis";
export const descricaoZaeon = "Aprenda com IA e construa projetos que mostram o que você sabe fazer. Valide suas habilidades e seja descoberto por empresas que buscam seu talento.";

export const siteConfig: Metadata = {
  metadataBase: new URL("https://zaeon.com.br"),
  title: tituloZaeon,
  description: descricaoZaeon,
  authors: {
    name: "Don Martinez",
    url: "https://github.com/web3-engineer",
  },
  // Palavras pelas quais a Zaeon deve ser achada: o que o produto faz de verdade (ver /capacidades e lib/paridade).
  keywords: ["Zaeon", "estudo com IA", "pesquisa acadêmica com IA", "agente de pesquisa", "deep research", "verificação de citações", "TCC com ABNT", "tutor de IA", "biblioteca com leitor", "memória de agente", "código aberto", "open source"],
  robots: { index: true, follow: true },
  category: "education",
} as const;
