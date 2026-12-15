/**
 * lib/chat/irParaFontePdf.ts — citação clicável → abrir o PDF na página com destaque (#499 Parte 5).
 * Conecta `FolhaDePapel`, `Fontes` (`StructuredAnswerView`), `StudyCoworkChat` (chat único) e `PdfViewer`.
 */
import type { LibraryFile } from "@/lib/useLibraryFiles";

export const EVT_ABRIR_FONTE_PDF = "zaeon:abrirFontePdf";

export type FontePdfAlvo = {
  titulo: string;
  documentoId?: string;
  pdfUrl?: string;
  page: number;
  citacao?: string;
  bbox?: [number, number, number, number];
};

/** Extrai o primeiro número de página de strings como "4", "4–5" ou números. */
export function extrairPaginaInicial(paginas?: string | number | null): number | null {
  if (typeof paginas === "number") return Number.isFinite(paginas) && paginas >= 1 ? Math.floor(paginas) : null;
  const m = String(paginas ?? "").match(/(\d{1,5})/);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) && n >= 1 ? n : null;
}

const normTitulo = (s: string) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\.pdf$/i, "")
    .replace(/[^a-z0-9]+/gi, " ")
    .trim()
    .toLowerCase();

/**
 * Encontra qual PDF da biblioteca ou o anexo ativo da conversa corresponde à citação clicada.
 */
export function acharArquivoDaFonte(
  files: readonly LibraryFile[],
  alvo: Pick<FontePdfAlvo, "titulo" | "documentoId" | "pdfUrl">,
  anexoAtivo?: { id: string; nome: string; dataUrl: string } | null,
): LibraryFile | null {
  if (alvo.pdfUrl) {
    const porUrl = files.find((f) => f.pdfUrl === alvo.pdfUrl);
    if (porUrl) return porUrl;
  }

  const tituloNorm = normTitulo(alvo.titulo);
  if (anexoAtivo?.dataUrl) {
    const anexoIdDoc = alvo.documentoId?.replace(/^anexo:/, "");
    if (anexoIdDoc === "a1" || anexoIdDoc === anexoAtivo.id || (tituloNorm && normTitulo(anexoAtivo.nome) === tituloNorm)) {
      return {
        id: anexoAtivo.id,
        title: anexoAtivo.nome,
        pdfUrl: anexoAtivo.dataUrl,
        source: "upload",
        savedAt: Date.now(),
      };
    }
  }

  if (alvo.documentoId) {
    const porId = files.find((f) => f.id === alvo.documentoId);
    if (porId) return porId;
  }

  if (!tituloNorm) return null;
  return (
    files.find((f) => normTitulo(f.title) === tituloNorm) ??
    files.find((f) => {
      const ft = normTitulo(f.title);
      return ft.length >= 4 && (ft.includes(tituloNorm) || tituloNorm.includes(ft));
    }) ??
    null
  );
}

/** Dispara o pedido de abertura de PDF na página (atendido pelo chat único e pelo PdfViewer). */
export function despacharFontePdf(alvo: FontePdfAlvo): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<FontePdfAlvo>(EVT_ABRIR_FONTE_PDF, { detail: alvo }));
  if (alvo.pdfUrl) {
    window.dispatchEvent(
      new CustomEvent("zaeon:gotoSource", {
        detail: {
          pdfUrl: alvo.pdfUrl,
          page: alvo.page,
          ...(alvo.citacao ? { citacao: alvo.citacao } : {}),
          ...(alvo.bbox ? { bbox: alvo.bbox } : {}),
        },
      }),
    );
  }
}
