import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MAX_CHARS_ANEXO } from "@/lib/agent/anexos";
import { criarCacheAnexos, ehHashAnexoValido, hashBytesSha256 } from "@/lib/agent/anexos-cache";
import { anexosDoCachePorHash, anexosDoFileData } from "@/lib/agent/anexos-server";

const dirsCriados: string[] = [];
const tempDir = () => {
  const d = mkdtempSync(path.join(os.tmpdir(), "zaeon-anexo-test-"));
  dirsCriados.push(d);
  return d;
};

afterEach(() => {
  while (dirsCriados.length) {
    const d = dirsCriados.pop()!;
    rmSync(d, { recursive: true, force: true });
  }
});

describe("#499 Parte 3 · cache por hash (extrair uma vez por conteúdo)", () => {
  it("valida SHA-256 hex e isola o cache por userId", async () => {
    const bytes = new TextEncoder().encode("conteudo-pdf-teste");
    const hash = hashBytesSha256(bytes);
    expect(ehHashAnexoValido(hash)).toBe(true);
    expect(ehHashAnexoValido("curto")).toBe(false);

    const cache = criarCacheAnexos({ dir: tempDir() });
    await cache.set(hash, [{ id: "a1", nome: "doc.pdf", tipo: "application/pdf", texto: "t".repeat(500) }], "user-1");

    expect((await cache.get(hash, "user-1"))?.[0]?.nome).toBe("doc.pdf");
    // Usuário diferente não reaproveita nem acessa entrada de outro usuário
    expect(await cache.get(hash, "user-2")).toBeNull();
  });

  it("sobrevive em L2 em disco (worker separado) e expira no TTL", async () => {
    let agora = 1_000_000;
    const dir = tempDir();
    const c1 = criarCacheAnexos({ dir, ttlMs: 5_000, agora: () => agora });
    const hash = hashBytesSha256(new Uint8Array([1, 2, 3, 4]));
    await c1.set(hash, [{ id: "a1", nome: "a.pdf", tipo: "application/pdf", texto: "x".repeat(500) }], "u1");

    // Outra instância sem memória (ex.: worker CHAT_BG) lê do disco
    const c2 = criarCacheAnexos({ dir, ttlMs: 5_000, agora: () => agora });
    expect((await c2.get(hash, "u1"))?.[0]?.nome).toBe("a.pdf");

    agora += 10_000;
    expect(await c2.get(hash, "u1")).toBeNull();
  });

  it("extrai PDF 1 vez no 1º turno e reutiliza via hash no 2º turno (e via `anexosDoCachePorHash`)", async () => {
    const fakePdf = Buffer.from("%PDF-1.4\nconteudo simulado").toString("base64");
    const dataUrl = `data:application/pdf;base64,${fakePdf}`;
    const cache = criarCacheAnexos({ dir: tempDir() });

    const paragrafos = Array.from({ length: 150 }, (_, i) => ({
      page: i + 1,
      text: i + 1 === 120
        ? "Fato secreto da página 120: índice K-499 confirmado."
        : `Texto longo da página ${i + 1} ${"palavra ".repeat(140)}`,
    }));
    const textoCompleto = paragrafos.map((p) => p.text).join("\n\n");
    const extrairPdf = vi.fn(async () => ({ texto: textoCompleto, paginas: 150, paragrafos }));

    // 1º turno: envia fileData -> extrai 1 vez, preserva 150 páginas sem corte de 120k
    const a1 = await anexosDoFileData(dataUrl, "manual-150p.pdf", { userId: "u42", cache, extrairPdf });
    expect(extrairPdf).toHaveBeenCalledTimes(1);
    expect(a1).toHaveLength(1);
    expect(a1[0]!.texto.length).toBeGreaterThan(MAX_CHARS_ANEXO);
    expect(a1[0]!.cortado).toBeUndefined();
    expect(a1[0]!.paginasTexto).toHaveLength(150);
    expect(a1[0]!.hash).toBeDefined();

    // 2º turno com o mesmo fileData -> NÃO chama extrairPdf de novo
    const a2 = await anexosDoFileData(dataUrl, "manual-150p.pdf", { userId: "u42", cache, extrairPdf });
    expect(extrairPdf).toHaveBeenCalledTimes(1);
    expect(a2[0]!.paginasTexto).toHaveLength(150);

    // 2º+ turno só com anexoId (sem fileData) -> recupera do cache instantaneamente
    const a3 = await anexosDoCachePorHash(a1[0]!.hash!, { userId: "u42", nome: "manual-renomeado.pdf", cache });
    expect(a3).not.toBeNull();
    expect(a3![0]!.nome).toBe("manual-renomeado.pdf");
    expect(a3![0]!.paginasTexto![119]!.texto).toContain("K-499");
  });

  it("PDF escaneado sem texto entra com escaneado: true quando visão está ativa e preserva bytes em cache", async () => {
    const fakeScan = Buffer.from("%PDF-1.4\nscan-only").toString("base64");
    const dataUrl = `data:application/pdf;base64,${fakeScan}`;
    const cache = criarCacheAnexos({ dir: tempDir() });

    const out = await anexosDoFileData(dataUrl, "scan.pdf", {
      userId: "u42",
      cache,
      extrairPdf: async () => ({ texto: "", paginas: 0, paragrafos: [] }),
      contarPaginas: async () => 3,
      visaoAtiva: true,
    });

    expect(out).toHaveLength(1);
    expect(out[0]!.escaneado).toBe(true);
    expect(out[0]!.paginas).toBe(3);
    expect(out[0]!.paginasSemTexto).toEqual([1, 2, 3]);
    const bytes = await cache.getPdfBytes(out[0]!.hash!, "u42");
    expect(bytes).not.toBeNull();
  });
});

