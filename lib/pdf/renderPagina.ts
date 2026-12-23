/**
 * lib/pdf/renderPagina.ts — renderiza uma PÁGINA de um PDF como PNG base64 pra inspeção visual
 * (#499 Parte 4: página escaneada, gráfico ou tabela desenhada sem texto extraível).
 * Usa `pdftoppm` (poppler-utils) em diretório temporário isolado e limpa na saída. Server-only.
 */
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
/** o lado maior de um A4 em polegadas: numa página comum, a imagem sai na resolução pedida */
const LADO_A4_POL = 11.69;

export type PaginaRenderizada =
  | { ok: true; mime: "image/png"; dataB64: string; pagina: number }
  | { ok: false; erro: string };

export type DepsRenderPagina = {
  renderizar?: (pdfBytes: Uint8Array, pagina: number, dpi: number) => Promise<string | null>;
  dpi?: number;
};

async function pdftoppmParaPngB64(pdfBytes: Uint8Array, pagina: number, dpi: number): Promise<string | null> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "zaeon-pdf-page-"));
  try {
    const inPdf = path.join(dir, "in.pdf");
    const outPrefix = path.join(dir, "page");
    await writeFile(inPdf, pdfBytes);
    await execFileAsync(
      "pdftoppm",
      // -scale-to: o lado maior tem teto em PIXELS. Só com -r, um PDF de página gigante viraria uma imagem de GBs.
      ["-png", "-scale-to", String(Math.round(dpi * LADO_A4_POL)), "-f", String(pagina), "-l", String(pagina), "-singlefile", inPdf, outPrefix],
      { timeout: 15_000, maxBuffer: 2 * 1024 * 1024 },
    );
    const png = await readFile(`${outPrefix}.png`);
    return png.length ? png.toString("base64") : null;
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/** Renderiza uma página 1-based de `pdfBytes` em PNG base64 (nunca lança). */
export async function renderPaginaPdf(
  pdfBytes: Uint8Array,
  pagina: number,
  deps: DepsRenderPagina = {},
): Promise<PaginaRenderizada> {
  const pg = Math.floor(Number(pagina));
  if (!pdfBytes?.length) return { ok: false, erro: "pdf_vazio" };
  if (!Number.isFinite(pg) || pg < 1) return { ok: false, erro: "pagina_invalida" };
  const dpi = Math.min(Math.max(72, Math.floor(deps.dpi ?? 140)), 220);

  try {
    const render = deps.renderizar ?? pdftoppmParaPngB64;
    const dataB64 = await render(pdfBytes, pg, dpi);
    if (!dataB64) return { ok: false, erro: "render_vazio" };
    return { ok: true, mime: "image/png", dataB64, pagina: pg };
  } catch (e: unknown) {
    return { ok: false, erro: `render_falhou: ${(e as Error)?.message ?? e}` };
  }
}

/** Conta páginas de um PDF via pdf.js (funciona mesmo em PDF escaneado sem camada de texto). */
export async function contarPaginasPdf(pdfBytes: Uint8Array): Promise<number> {
  if (!pdfBytes?.length) return 0;
  try {
    const pdfjs: any = await (await import("@/lib/pdf/pdfjs")).carregarPdfjs();
    const doc = await pdfjs.getDocument({
      data: pdfBytes.slice(),
      useWorkerFetch: false,
      isEvalSupported: false,
      disableFontFace: true,
      verbosity: 0,
    }).promise;
    return Number(doc?.numPages ?? 0) || 0;
  } catch {
    return 0;
  }
}

