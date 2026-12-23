// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import {
  EVT_ABRIR_FONTE_PDF,
  acharArquivoDaFonte,
  despacharFontePdf,
  extrairPaginaInicial,
  type FontePdfAlvo,
} from "@/lib/chat/irParaFontePdf";
import type { LibraryFile } from "@/lib/useLibraryFiles";

describe("#499 Parte 5 · irParaFontePdf", () => {
  const files: LibraryFile[] = [
    { id: "lib-1", title: "Apostila Biologia", pdfUrl: "/api/files/1.pdf", source: "upload", savedAt: 1 },
    { id: "lib-2", title: "Manual de Termodinâmica.pdf", pdfUrl: "/api/files/2.pdf", source: "upload", savedAt: 2 },
  ];

  it("extrairPaginaInicial lê página simples, faixa e rejeita inválidos", () => {
    expect(extrairPaginaInicial("12")).toBe(12);
    expect(extrairPaginaInicial("4–7")).toBe(4);
    expect(extrairPaginaInicial(120)).toBe(120);
    expect(extrairPaginaInicial("")).toBeNull();
  });

  it("acharArquivoDaFonte encontra pelo pdfUrl, anexo ativo, id ou título normalizado", () => {
    expect(acharArquivoDaFonte(files, { titulo: "x", pdfUrl: "/api/files/2.pdf" })?.id).toBe("lib-2");
    expect(acharArquivoDaFonte(files, { titulo: "Manual de Termodinamica" })?.id).toBe("lib-2");
    expect(acharArquivoDaFonte(files, { titulo: "Apostila", documentoId: "lib-1" })?.id).toBe("lib-1");
    expect(
      acharArquivoDaFonte(files, { titulo: "contrato.pdf", documentoId: "anexo:a1" }, { id: "anexo-99", nome: "contrato.pdf", dataUrl: "data:application/pdf;base64,AAA" })?.pdfUrl,
    ).toBe("data:application/pdf;base64,AAA");
  });

  it("nunca abre o documento ERRADO: 'a1' de um anexo já trocado e nome parecido com dois", () => {
    const outro = { id: "x", nome: "Edital.pdf", dataUrl: "data:application/pdf;base64,AAA" };
    expect(acharArquivoDaFonte([], { titulo: "Contrato", documentoId: "anexo:a1" }, outro)).toBeNull();
    const dois = [{ ...files[0]!, id: "m1", title: "Manual A" }, { ...files[0]!, id: "m2", title: "Manual B" }];
    expect(acharArquivoDaFonte(dois, { titulo: "Manual" })).toBeNull();
  });

  it("despacharFontePdf emite EVT_ABRIR_FONTE_PDF e zaeon:gotoSource quando há pdfUrl", () => {
    const eventos: Array<{ type: string; detail: any }> = [];
    const onFonte = vi.fn((e: Event) => eventos.push({ type: e.type, detail: (e as CustomEvent<FontePdfAlvo>).detail }));
    const onGoto = vi.fn((e: Event) => eventos.push({ type: e.type, detail: (e as CustomEvent).detail }));
    window.addEventListener(EVT_ABRIR_FONTE_PDF, onFonte);
    window.addEventListener("zaeon:gotoSource", onGoto);
    try {
      despacharFontePdf({ titulo: "Manual", pdfUrl: "/m.pdf", page: 12, citacao: "trecho", bbox: [1, 2, 3, 4] });
      expect(eventos).toHaveLength(2);
      expect(eventos[0]!.type).toBe(EVT_ABRIR_FONTE_PDF);
      expect(eventos[1]!.type).toBe("zaeon:gotoSource");
      expect(eventos[1]!.detail).toMatchObject({ pdfUrl: "/m.pdf", page: 12, bbox: [1, 2, 3, 4] });
    } finally {
      window.removeEventListener(EVT_ABRIR_FONTE_PDF, onFonte);
      window.removeEventListener("zaeon:gotoSource", onGoto);
    }
  });
});
