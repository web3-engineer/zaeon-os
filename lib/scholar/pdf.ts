import type { Paragraph, Block } from "./types";

export interface StructuredText {
  paragraphs: Paragraph[];
  markdown?: string;
  blocks?: Block[];
  /** páginas que eram só imagem e foram lidas por OCR no pdf-loader; `faltaram` = ficaram sem ler (teto ou tempo) */
  ocr?: { paginas: number[]; faltaram: number };
}

/** O OCR de um escaneado leva mais que a leitura comum: leitura (30 s) + espera da vez (20 s) + OCR (90 s). */
export const TEMPO_DO_LOADER_MS = 150_000;

const VALID_BLOCK = new Set(["heading", "paragraph", "table", "figure"]);

/**
 * Normaliza/valida a resposta do pdf-loader. Pura e testável.
 * Retorna null se não houver texto útil (deixa o fallback pdf.js agir).
 */
export function parseLoaderResponse(json: any): StructuredText | null {
  if (!json || typeof json !== "object") return null;
  const rawParas = Array.isArray(json.paragraphs) ? json.paragraphs : [];
  const paragraphs: Paragraph[] = rawParas
    .map((p: any, i: number) => ({
      idx: typeof p?.idx === "number" ? p.idx : i,
      page: typeof p?.page === "number" ? p.page : undefined,
      text: typeof p?.text === "string" ? p.text.trim() : "",
    }))
    .filter((p: Paragraph) => p.text);
  if (!paragraphs.length) return null;

  const markdown =
    typeof json.markdown === "string" && json.markdown.trim() ? json.markdown : undefined;

  const blocks: Block[] | undefined = Array.isArray(json.blocks)
    ? json.blocks.map((b: any) => ({
        type: VALID_BLOCK.has(b?.type) ? b.type : "paragraph",
        ...(typeof b?.level === "number" && Number.isFinite(b.level) && b.level >= 1
          ? { level: b.level }
          : {}),
        page: typeof b?.page === "number" ? b.page : undefined,
        bbox:
          Array.isArray(b?.bbox) &&
          b.bbox.length === 4 &&
          b.bbox.every((n: any) => typeof n === "number")
            ? (b.bbox as [number, number, number, number])
            : undefined,
        text: typeof b?.text === "string" ? b.text : "",
      }))
    : undefined;

  const paginasOcr: number[] = Array.isArray(json.ocr?.paginas)
    ? json.ocr.paginas.filter((n: any) => Number.isInteger(n) && n >= 1)
    : [];
  const faltaram = Number.isInteger(json.ocr?.faltaram) && json.ocr.faltaram > 0 ? (json.ocr.faltaram as number) : 0;
  const ocr = paginasOcr.length || faltaram ? { paginas: paginasOcr, faltaram } : undefined;

  return { paragraphs, markdown, blocks, ...(ocr ? { ocr } : {}) };
}

/**
 * Leitura ESTRUTURADA via microserviço pdf-loader (se PDF_LOADER_URL existir).
 * Nunca lança — retorna null pra que o chamador caia no pdf.js.
 */
export async function extractPdfStructured(data: Uint8Array): Promise<StructuredText | null> {
  const base = process.env.PDF_LOADER_URL;
  if (!base) return null;
  try {
    const form = new FormData();
    const blob = new Blob([data as unknown as BlobPart], { type: "application/pdf" });
    form.append("file", blob, "in.pdf");
    const res = await fetch(`${base.replace(/\/$/, "")}/extract`, {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(TEMPO_DO_LOADER_MS),
    });
    if (!res.ok) return null;
    return parseLoaderResponse(await res.json());
  } catch {
    return null; // serviço fora/timeout → fallback pro pdf.js (nunca derruba a pesquisa)
  }
}

export function splitParagraphs(text: string): string[] {
  return text
    .split(/\n\s*\n+/)
    .map((s) => s.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

export function paragraphsFromPages(pages: { page: number; text: string }[]): Paragraph[] {
  const out: Paragraph[] = [];
  let idx = 0;
  for (const pg of pages) {
    for (const para of splitParagraphs(pg.text)) {
      out.push({ idx: idx++, page: pg.page, text: para });
    }
  }
  return out;
}

// Impure: extract per-page text with pdfjs-dist (Node, no worker), then attribute.
export async function extractPdfParagraphs(data: Uint8Array): Promise<Paragraph[]> {
  // a extração por LINHA e PARÁGRAFO da skill de leitura (lib/pdf/ler), com o pdf.js carregado sem o módulo `canvas`
  // (lib/pdf/pdfjs) — antes este caminho quebrava no Node com "Cannot find module 'canvas'" e juntava a página inteira
  const { linhasDoPdfjs, paragrafosDasLinhas } = await import("@/lib/pdf/ler");
  const porPagina = await linhasDoPdfjs(data);
  return porPagina.flatMap((p) => paragrafosDasLinhas(p.page, p.linhas)).map((p, idx) => ({ ...p, idx }));
}
