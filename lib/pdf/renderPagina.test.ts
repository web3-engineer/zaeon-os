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
});

