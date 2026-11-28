import { describe, it, expect } from "vitest";
import { cartaoDoBloco } from "./bloco";

const BOM = { slug: "solana-basico", titulo: "Solana básico", descricao: "do zero", nicho: "blockchain", status: "aberto", apoios: 3, autor: "Ana", quest: null };

describe("cartaoDoBloco", () => {
  it("bloco pedido-estudo válido → cartão", () => {
    expect(cartaoDoBloco("pedido-estudo", JSON.stringify(BOM))).toEqual(BOM);
  });
  it("slug fora do formato, JSON quebrado, linguagem errada ou título ausente → null", () => {
    expect(cartaoDoBloco("pedido-estudo", JSON.stringify({ ...BOM, slug: "../x" }))).toBeNull();
    expect(cartaoDoBloco("pedido-estudo", "{oi")).toBeNull();
    expect(cartaoDoBloco("json", JSON.stringify(BOM))).toBeNull();
    expect(cartaoDoBloco("pedido-estudo", JSON.stringify({ ...BOM, titulo: 3 }))).toBeNull();
  });
  it("corta textos longos; apoios inválidos viram 1", () => {
    const c = cartaoDoBloco("pedido-estudo", JSON.stringify({ ...BOM, titulo: "t".repeat(500), descricao: "d".repeat(5000), apoios: -4 }));
    expect(c?.titulo).toHaveLength(120);
    expect(c?.descricao).toHaveLength(1000);
    expect(c?.apoios).toBe(1);
  });
});
