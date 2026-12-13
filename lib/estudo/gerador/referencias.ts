/**
 * lib/estudo/gerador/referencias — as FONTES de cada lição do estudo gerado (dez/2026, pedido do Martinez: "muita
 * referência"). O desenho segue o STORM (stanford-oval/storm): pesquisar ANTES de escrever, entregar ao modelo uma lista
 * numerada de fontes reais e exigir citação [n] no texto. A seção "## Referências" é escrita AQUI, pelo código, a partir
 * do que a busca achou — o modelo só cita por número, então não há referência inventada.
 * Tudo aqui é puro, menos `buscarFontes` (que chama lib/scholar/retrieve e nunca derruba a lição).
 */
import type { Paper } from "@/lib/scholar/types";

/** quantas fontes entram no pedido da lição (mais que isso o modelo não lê com atenção) */
export const MAX_FONTES = 10;
/** com fontes à mão, a lição precisa citar pelo menos isto de fontes diferentes */
export const MIN_CITADAS = 3;

export type Fonte = { n: number; titulo: string; autores: string[]; ano?: number; veiculo?: string; doi?: string; url?: string; resumo?: string };

const limpo = (s: unknown, max: number) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, max) : "");

/**
 * PURO: os artigos achados → as fontes numeradas da lição. Só entra o que tem título e autor; as mais citadas e as com
 * resumo primeiro (o modelo escreve melhor sobre o que consegue ler), sem título repetido.
 */
export function fontesDosArtigos(papers: Paper[], max = MAX_FONTES): Fonte[] {
  const vistos = new Set<string>();
  return papers
    .filter((p) => limpo(p.title, 300) && Array.isArray(p.authors) && p.authors.some((a) => limpo(a, 80)))
    .sort((a, b) => Number(!!b.abstract) - Number(!!a.abstract) || (b.citationCount ?? 0) - (a.citationCount ?? 0))
    .filter((p) => { const k = limpo(p.title, 300).toLowerCase(); if (vistos.has(k)) return false; vistos.add(k); return true; })
    .slice(0, max)
    .map((p, i) => ({
      n: i + 1, titulo: limpo(p.title, 300), autores: p.authors.map((a) => limpo(a, 80)).filter(Boolean),
      ...(p.year ? { ano: p.year } : {}), ...(limpo(p.venue, 160) ? { veiculo: limpo(p.venue, 160) } : {}),
      ...(limpo(p.doi, 200) ? { doi: limpo(p.doi, 200) } : {}),
      ...(limpo(p.url, 400) || p.arxivId ? { url: limpo(p.url, 400) || `https://arxiv.org/abs/${p.arxivId}` } : {}),
      ...(limpo(p.abstract, 600) ? { resumo: limpo(p.abstract, 600) } : {}),
    }));
}

/** "Vaswani, A. et al." — os 3 primeiros autores e "et al." */
const autoria = (autores: string[]) => (autores.length > 3 ? `${autores.slice(0, 3).join(", ")} et al.` : autores.join(", "));

/** PURO: o bloco que vai no pedido ao modelo (a lista que ele pode citar) */
export function fontesNoPedido(fontes: Fonte[]): string {
  if (!fontes.length) return "";
  const linhas = fontes.map((f) => `[${f.n}] ${autoria(f.autores)} (${f.ano ?? "s.d."}). ${f.titulo}.${f.veiculo ? ` ${f.veiculo}.` : ""}${f.resumo ? `\n    Resumo: ${f.resumo}` : ""}`);
  return `FONTES (reais, achadas na busca acadêmica — cite pelo número entre colchetes, ex.: [2] ou [1, 4]):\n${linhas.join("\n")}`;
}

/** PURO: os números citados no texto ([2], [1, 4], [3-5]) que existem na lista de fontes */
export function citadasNoTexto(texto: string, total: number): Set<number> {
  const out = new Set<number>();
  for (const m of texto.matchAll(/\[(\d{1,2}(?:\s*[-–,]\s*\d{1,2})*)\]/g)) {
    for (const parte of m[1]!.split(",")) {
      const [a, b] = parte.split(/[-–]/).map((x) => Number(x.trim()));
      for (let n = a!; n <= (b ?? a!); n++) if (n >= 1 && n <= total) out.add(n);
    }
  }
  return out;
}

/** uma referência por linha, no jeito de ler (autores, ano, título, veículo, link) */
export function referenciaFormatada(f: Fonte): string {
  const link = f.doi ? `https://doi.org/${f.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//, "")}` : f.url;
  return `${autoria(f.autores)} (${f.ano ?? "s.d."}). **${f.titulo}**.${f.veiculo ? ` _${f.veiculo}_.` : ""}${link ? ` ${link}` : ""}`;
}

/**
 * PURO: o fim da lição. "## Referências" com as citadas, NA NUMERAÇÃO do texto (o [3] do texto é o 3. daqui), e
 * "## Para ir além" com as que a busca achou e o texto não usou. Sem fontes: nada (a lição não ganha seção vazia).
 */
export function secaoDeReferencias(texto: string, fontes: Fonte[]): string {
  if (!fontes.length) return "";
  const citadas = citadasNoTexto(texto, fontes.length);
  const usadas = fontes.filter((f) => citadas.has(f.n));
  const outras = fontes.filter((f) => !citadas.has(f.n)).slice(0, 5);
  const partes: string[] = [];
  if (usadas.length) partes.push(`## Referências\n\n${usadas.map((f) => `${f.n}. ${referenciaFormatada(f)}`).join("\n")}`);
  if (outras.length) partes.push(`## Para ir além\n\n${outras.map((f) => `- ${referenciaFormatada(f)}`).join("\n")}`);
  return partes.join("\n\n");
}

/** o modelo às vezes escreve a sua própria "## Referências" (com coisa inventada): sai, a de verdade entra no lugar */
export const semReferenciasDoModelo = (texto: string): string =>
  texto.replace(/\n##\s+(Refer[êe]ncias|Bibliografia|Fontes|Para ir al[ée]m|Leituras?[^\n]*)\b[\s\S]*?(?=\n##\s|$)/gi, "").trim();

/** a busca das fontes da lição: a lição + o tema, e o tema sozinho. Nunca lança (sem fonte, a lição sai sem citação) */
export async function buscarFontes(licao: string, tema: string, dominio?: string): Promise<Fonte[]> {
  try {
    const { retrievePapers } = await import("@/lib/scholar/retrieve");
    const r = await retrievePapers([`${licao} ${tema}`.slice(0, 200), tema.slice(0, 200)], { domain: dominio, minResults: 8, prazoFonteMs: 9_000 });
    return fontesDosArtigos(r.papers);
  } catch (e) {
    console.warn("[estudo-gerar] busca de fontes falhou:", (e as Error)?.message);
    return [];
  }
}
