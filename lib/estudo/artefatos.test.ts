import { describe, expect, it } from "vitest";
import { ARTEFATOS, modeloDe, pedidoParaAura } from "./artefatos";
import { LANGS_CODIGO, ehTipoEditavel } from "./server";

describe("o cardápio do +", () => {
  it("todo modelo é de um tipo que o servidor aceita criar, e código tem linguagem aceita", () => {
    for (const m of ARTEFATOS) {
      expect(ehTipoEditavel(m.tipo)).toBe(true);
      if (m.tipo === "codigo") expect(LANGS_CODIGO).toContain(m.lang);
      expect(m.arquivo.length).toBeLessThanOrEqual(120);
    }
    expect(new Set(ARTEFATOS.map((m) => m.id)).size).toBe(ARTEFATOS.length);
  });
  it("o bloco de notas nasce vazio; o diagrama já é um bloco mermaid com rótulos entre aspas", () => {
    expect(modeloDe("notas")).toMatchObject({ tipo: "texto", conteudo: "" });
    expect(modeloDe("diagrama")!.conteudo).toMatch(/^```mermaid\n[\s\S]*\["Ideia"\][\s\S]*```\n$/);
  });
  it("'Outra coisa' vira um pedido pra Aura (curto demais = nada)", () => {
    expect(pedidoParaAura("  um   mapa mental  da lição ")).toBe("Cria nesta lição: um mapa mental da lição");
    expect(pedidoParaAura("a")).toBeNull();
    expect(pedidoParaAura("x".repeat(900))!.length).toBeLessThan(450);
  });
});
