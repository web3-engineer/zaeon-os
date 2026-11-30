/** Marketplace na devnet · o dinheiro: preço em US$ (5–20) → lamports pela cotação, e a divisão 90/10. */
import { describe, it, expect } from "vitest";
import { precoValido, usdEmLamports, dividir, memoDaCompra, PRECO_MIN_USD, PRECO_MAX_USD, PRAZO_CHECKOUT_MS } from "./preco";

describe("preço do curso", () => {
  it("vale de US$ 5 a US$ 20", () => {
    expect([PRECO_MIN_USD, PRECO_MAX_USD, PRAZO_CHECKOUT_MS]).toEqual([5, 20, 600_000]);
    for (const v of [5, 20, 12.5]) expect(precoValido(v)).toBe(true);
    for (const v of [4.99, 21, "10", NaN, null, undefined, Infinity]) expect(precoValido(v)).toBe(false);
  });
  it("US$ → lamports pela cotação, arredondando PRA CIMA", () => {
    expect(usdEmLamports(10, 80)).toBe(125_000_000n);
    expect(usdEmLamports(5, 3)).toBe(1_666_666_667n);
  });
  it("90% pro autor, 10% pra Zaeon, sem perder lamport", () => {
    expect(dividir(125_000_000n)).toEqual({ autor: 112_500_000n, zaeon: 12_500_000n });
    const d = dividir(101n);
    expect(d.autor + d.zaeon).toBe(101n);
    expect(d.autor).toBe(90n);
  });
  it("o memo da compra", () => {
    expect(memoDaCompra("abc")).toBe("zaeon:compra:abc");
  });
});

describe("revisão · cotação velha não trava preço", () => {
  it("ao vivo ou cache recente → usa; cache de mais de 5 min → null", async () => {
    const { cotacaoUsavel } = await import("./preco");
    const agora = Date.parse("2026-11-28T12:00:00Z");
    expect(cotacaoUsavel({ solUsd: 80, em: agora - 30_000, fonte: "coingecko" }, agora)).toEqual({ solUsd: 80 });
    expect(cotacaoUsavel({ solUsd: 80, em: agora - 4 * 60_000, fonte: "cache" }, agora)).toEqual({ solUsd: 80 });
    expect(cotacaoUsavel({ solUsd: 80, em: agora - 6 * 60_000, fonte: "cache" }, agora)).toBeNull();
    expect(cotacaoUsavel(null, agora)).toBeNull();
  });
});
