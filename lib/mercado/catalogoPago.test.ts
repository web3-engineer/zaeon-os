/** Marketplace na devnet · só 7 itens grátis; o resto do catálogo é pago (US$ 5–20 pela raridade). Nada some. */
import { describe, it, expect } from "vitest";
import { GRATIS_NO_MERCADO, PRECO_POR_RARIDADE, precoUsdDoItem, itemPagoDe } from "./catalogoPago";
import { CATALOGO } from "@/lib/estudos/vitrine";
import { QUESTS_ESQUELETOS, itemVitrineDaQuest } from "@/lib/forja/catalogoQuests";
import { PRECO_MIN_USD, PRECO_MAX_USD } from "./preco";

describe("os grátis", () => {
  it("são Octa Code, Eiffel, Noether, os 4 primeiros projetos e a trilha Solana Basics", () => {
    expect([...GRATIS_NO_MERCADO].sort()).toEqual(["eiffel-cad", "forja:app-de-clima", "forja:calculadora", "forja:lista-de-tarefas", "forja:quiz", "forja:solana-basico", "noether-matematica", "octa-code"]);
  });
  it("todos existem no catálogo ou nas trilhas (nenhum id errado)", () => {
    const ids = new Set([...CATALOGO, ...QUESTS_ESQUELETOS.map(itemVitrineDaQuest)].map((i) => i.id));
    for (const id of GRATIS_NO_MERCADO) expect(ids.has(id), id).toBe(true);
  });
});

describe("precoUsdDoItem", () => {
  it("grátis → 0; o resto pela raridade, sempre entre US$ 5 e 20", () => {
    expect(PRECO_POR_RARIDADE).toEqual({ comum: 5, rara: 9, epica: 14, lendaria: 20 });
    const octa = CATALOGO.find((i) => i.id === "octa-code")!;
    expect(precoUsdDoItem(octa)).toBe(0);
    const pagos = CATALOGO.filter((i) => !GRATIS_NO_MERCADO.has(i.id));
    expect(pagos.length).toBeGreaterThan(70);
    for (const it of pagos) {
      const p = precoUsdDoItem(it);
      expect(p, it.id).toBe(PRECO_POR_RARIDADE[it.raridade]);
      expect(p >= PRECO_MIN_USD && p <= PRECO_MAX_USD).toBe(true);
    }
  });
  it("estudo de exemplo também vira pago (nada fica de fora)", () => {
    const ex = CATALOGO.find((i) => i.exemploEstudo)!;
    expect(precoUsdDoItem(ex)).toBeGreaterThanOrEqual(5);
  });
});

describe("itemPagoDe (o SERVIDOR decide o preço, não o navegador)", () => {
  it("acha o item pelo id entre os catálogos; grátis ou inexistente → null", () => {
    const extra = [{ ...CATALOGO[0], id: "skill:x", raridade: "rara" as const }];
    expect(itemPagoDe("skill:x", extra)).toEqual({ id: "skill:x", titulo: CATALOGO[0].titulo, precoUsd: 9 });
    const ps5 = CATALOGO.find((i) => i.id === "ps5-rev")!;
    expect(itemPagoDe("ps5-rev")).toEqual({ id: "ps5-rev", titulo: ps5.titulo, precoUsd: PRECO_POR_RARIDADE[ps5.raridade] });
    expect(itemPagoDe("octa-code")).toBeNull();
    expect(itemPagoDe("nao-existe")).toBeNull();
  });
});
