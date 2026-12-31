/**
 * AS FORMAS DE ESTUDAR UMA OBRA, além de ler: ouvir (leitura guiada pela voz da casa), podcast (duas vozes conversando
 * sobre a obra) e vídeo (slides narrados com a Zaeon). Nada disso é motor novo: aqui só se leva a OBRA até o que a casa
 * já tem (lib/videodoc para o texto e o vídeo, lib/studio para o podcast, lib/voice para a voz).
 * Este arquivo é a parte PURA (serve à tela e ao servidor); buscar o texto de verdade fica em ./estudar (só servidor).
 */
import type { Documento } from "@/lib/blueprint/tipos";
import type { Obra } from "./tipos";

export const FORMAS = ["ler", "ouvir", "podcast", "video"] as const;
export type Forma = (typeof FORMAS)[number];
export const NOME_FORMA: Record<Forma, string> = { ler: "Ler", ouvir: "Ouvir", podcast: "Podcast", video: "Vídeo" };
export const formaDe = (v: unknown): Forma => (FORMAS.includes(v as Forma) ? (v as Forma) : "ler");

/** A obra como o "documento" que o vídeo e o leitor de texto da casa entendem: o PDF livre, ou o DOI. */
export function documentoDaObra(o: Obra): Documento {
  return {
    id: `obra:${o.id ?? o.chave}`, titulo: o.titulo, tipo: o.tipo === "livro" ? "livro" : "artigo", base: false,
    ...(o.pdfUrl ? { url: o.pdfUrl } : o.doi ? { url: `https://doi.org/${o.doi}` } : {}),
    ...(o.doi ? { ref: o.doi } : {}),
  };
}
/** como o podcast desta obra é achado de novo no Studio (um por pessoa e por obra) */
export const chaveNoEstudio = (obraId: string): string => `obra:${obraId}`;

export const MAX_PARAGRAFO = 900;
const limpar = (s: string): string =>
  s.replace(/!\[[^\]]*\]\([^)]*\)/g, " ").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/^[#>\-*\s]+/, "").replace(/[*_`]{1,3}/g, "").replace(/\s+/g, " ").trim();
/**
 * O texto da obra em parágrafos para ler em voz alta: sem marcação, sem linhas de tabela nem números de página soltos;
 * pedaços muito curtos se juntam ao seguinte e os longos quebram no fim de uma frase (a voz aceita pouco por vez).
 */
export function paragrafosDeLeitura(texto: string, max = MAX_PARAGRAFO): string[] {
  const brutos = texto.split(/\n\s*\n|\n(?=#{1,6}\s)/).map(limpar).filter((p) => p && !/^[\d\s.|:–-]+$/.test(p) && !p.startsWith("|"));
  const juntos: string[] = [];
  for (const p of brutos) {
    const antes = juntos[juntos.length - 1];
    if (antes !== undefined && antes.length < 60 && antes.length + p.length < max) juntos[juntos.length - 1] = `${antes}${/[.:!?]$/.test(antes) ? "" : "."} ${p}`;
    else juntos.push(p);
  }
  const fim: string[] = [];
  for (const p of juntos) {
    let resto = p;
    while (resto.length > max) {
      const corte = Math.max(resto.lastIndexOf(". ", max), resto.lastIndexOf("? ", max), resto.lastIndexOf("! ", max), resto.lastIndexOf("; ", max));
      const ate = corte > max * 0.4 ? corte + 1 : resto.lastIndexOf(" ", max) > 0 ? resto.lastIndexOf(" ", max) : max;
      fim.push(resto.slice(0, ate).trim());
      resto = resto.slice(ate).trim();
    }
    if (resto) fim.push(resto);
  }
  return fim;
}
