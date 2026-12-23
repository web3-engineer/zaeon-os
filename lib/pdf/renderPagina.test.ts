import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { renderPaginaPdf } from "@/lib/pdf/renderPagina";

describe("#499 Parte 4 · renderPaginaPdf", () => {
  it("valida entrada vazia ou página inválida antes de chamar renderer", async () => {
    expect(await renderPaginaPdf(new Uint8Array(), 1)).toEqual({ ok: false, erro: "pdf_vazio" });
    expect(await renderPaginaPdf(new Uint8Array([1, 2]), 0)).toEqual({ ok: false, erro: "pagina_invalida" });
  });

  it("renderiza página com função injetável e retorna image/png em base64", async () => {
    const out = await renderPaginaPdf(new Uint8Array([37, 80, 68, 70]), 4, {
      renderizar: async (_b, pg, dpi) => (pg === 4 && dpi === 140 ? "iVBORw0KGgo=" : null),
    });
    expect(out).toEqual({ ok: true, mime: "image/png", dataB64: "iVBORw0KGgo=", pagina: 4 });
  });

  const temPdftoppm = spawnSync("pdftoppm", ["-v"]).error === undefined;
  it.skipIf(!temPdftoppm)("PDF de página GIGANTE sai numa imagem de tamanho normal (sem teto, seriam GBs de memória)", async () => {
    const pdf = "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n"
      + "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 14400 14400]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF";
    const r = await renderPaginaPdf(new TextEncoder().encode(pdf), 1);
    expect(r.ok).toBe(true);
    const png = Buffer.from((r as { dataB64: string }).dataB64, "base64");
    expect(Math.max(png.readUInt32BE(16), png.readUInt32BE(20))).toBeLessThanOrEqual(1700);
  });
});
