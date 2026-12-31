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

// ───────────── capítulos ─────────────
export type Capitulo = { titulo: string; texto: string };
/** o que o roteiro de podcast e de vídeo lê de uma vez (o mesmo teto dos motores da casa) */
export const MAX_CAPITULO = 28_000;
const MIN_CAPITULO = 1_500;
const tituloLimpo = (l: string): string => l.replace(/^#{1,6}\s+/, "").replace(/[*_`]/g, "").replace(/\s+/g, " ").trim().slice(0, 120);

/**
 * A obra em CAPÍTULOS, para ouvir, podcast e vídeo cobrirem o livro inteiro (e não só o começo): corta nos títulos do
 * texto (o nível mais alto que aparece pelo menos duas vezes); capítulo pequeno demais se junta ao vizinho e o grande
 * demais vira "parte 2, 3…" no fim de um parágrafo. Sem títulos, corta por tamanho em "Parte N".
 */
export function capitulosDoTexto(texto: string, max = MAX_CAPITULO, min = MIN_CAPITULO): Capitulo[] {
  const limpo = texto.replace(/\r/g, "").trim();
  if (!limpo) return [];
  const linhas = limpo.split("\n");
  const niveis = [1, 2, 3].map((n) => linhas.filter((l) => new RegExp(`^#{${n}}\\s+\\S`).test(l)).length);
  const nivel = niveis.findIndex((q) => q >= 2) + 1;
  let brutos: Capitulo[] = [];
  if (nivel) {
    const re = new RegExp(`^#{1,${nivel}}\\s+\\S`);
    let atual: Capitulo = { titulo: "", texto: "" };
    for (const l of linhas) {
      if (re.test(l)) { if (atual.texto.trim()) brutos.push(atual); atual = { titulo: tituloLimpo(l), texto: "" }; }
      else atual.texto += `${l}\n`;
    }
    if (atual.texto.trim()) brutos.push(atual);
  } else brutos = [{ titulo: "", texto: limpo }];
  // pequeno demais: junta ao seguinte (o título do primeiro fica)
  const juntos: Capitulo[] = [];
  for (const c of brutos) {
    const antes = juntos[juntos.length - 1];
    if (antes && antes.texto.length < min) { antes.texto += `\n${c.titulo ? `${c.titulo}\n\n` : ""}${c.texto}`; antes.titulo = antes.titulo || c.titulo; }
    else juntos.push({ ...c });
  }
  if (juntos.length > 1 && juntos[juntos.length - 1].texto.length < min) { const ult = juntos.pop()!; juntos[juntos.length - 1].texto += `\n${ult.titulo ? `${ult.titulo}\n\n` : ""}${ult.texto}`; }
  // grande demais: parte no fim de um parágrafo
  const fim: Capitulo[] = [];
  for (const c of juntos) {
    if (c.texto.length <= max) { fim.push(c); continue; }
    const blocos = c.texto.split(/\n\s*\n/);
    let parte = "", n = 1;
    const fechar = () => { if (parte.trim()) { fim.push({ titulo: c.titulo ? (n === 1 ? c.titulo : `${c.titulo} (parte ${n})`) : "", texto: parte }); n += 1; parte = ""; } };
    for (const b of blocos) {
      if (parte && parte.length + b.length > max) fechar();
      let resto = b;
      while (resto.length > max) { fechar(); const ate = resto.lastIndexOf(" ", max) > 0 ? resto.lastIndexOf(" ", max) : max; parte = resto.slice(0, ate); fechar(); resto = resto.slice(ate); }
      parte += `${parte ? "\n\n" : ""}${resto}`;
    }
    fechar();
  }
  return fim.map((c, i) => ({ titulo: c.titulo || (fim.length > 1 ? `Parte ${i + 1}` : "A obra"), texto: c.texto.trim() }));
}

/**
 * A obra inteira em pouco espaço, para o podcast e o vídeo "da obra toda": o começo de cada capítulo, com o título,
 * em partes iguais. (Melhor que só os primeiros 30 mil caracteres, que num livro mal passam do prefácio.)
 */
export function panoramaDaObra(caps: Capitulo[], max = MAX_CAPITULO): string {
  if (!caps.length) return "";
  if (caps.length === 1) return caps[0].texto.slice(0, max);
  const cada = Math.max(400, Math.floor(max / caps.length) - 80);
  return caps.map((c) => `## ${c.titulo}\n\n${c.texto.slice(0, cada)}`).join("\n\n").slice(0, max);
}
export const capituloDe = (v: unknown): number | null => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v < 2000 ? v : null);
