/** Marketplace · na vitrine: o item é pago na devnet? já é da pessoa? (o "conectado" de um item pago vem da compra) */
import { describe, it, expect } from "vitest";
import { compraDoItem } from "./vitrinePaga";
import { CATALOGO } from "@/lib/estudos/vitrine";

const ps5 = CATALOGO.find((i) => i.id === "ps5-rev")!;
const octa = CATALOGO.find((i) => i.id === "octa-code")!;

describe("compraDoItem", () => {
  it("marketplace desligado → nada é cobrado (a vitrine fica como antes)", () => {
    expect(compraDoItem(ps5, { ligado: false, itens: [] })).toEqual({ pago: false, precoUsd: 0, meu: false });
  });
  it("ligado: item pago e não comprado → pago, com o preço; comprado → meu", () => {
    expect(compraDoItem(ps5, { ligado: true, itens: [] })).toMatchObject({ pago: true, meu: false });
    expect(compraDoItem(ps5, { ligado: true, itens: [] }).precoUsd).toBeGreaterThanOrEqual(5);
    expect(compraDoItem(ps5, { ligado: true, itens: ["ps5-rev"] }).meu).toBe(true);
  });
  it("os 7 grátis, as pastas de pesquisa e o curso de autor (tem checkout próprio) não entram nesta regra", () => {
    expect(compraDoItem(octa, { ligado: true, itens: [] }).pago).toBe(false);
    expect(compraDoItem({ ...ps5, pasta: { slug: "x", partes: [] } as any }, { ligado: true, itens: [] }).pago).toBe(false);
    expect(compraDoItem({ ...ps5, cursoAutor: { slug: "x" } }, { ligado: true, itens: [] }).pago).toBe(false);
    // o curso do estudo revisado tem o preço e a compra dele (Checkout com `estudo`), não o do catálogo
    expect(compraDoItem({ ...ps5, cursoEstudo: { slug: "x" } }, { ligado: true, itens: [] }).pago).toBe(false);
  });
});
