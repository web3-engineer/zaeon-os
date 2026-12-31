import { describe, it, expect } from "vitest";
import { custoEstimadoUsd, custoDoAlvoUsd, precoDe, PRECO_DESCONHECIDO, USD_POR_MILHAO } from "./preco";

describe("preco", () => {
  it("cobra prompt, completion e cached cada um pelo seu preço", () => {
    const p = USD_POR_MILHAO["claude-sonnet"];
    const usd = custoEstimadoUsd("claude-sonnet", { promptTokens: 1_000_000, completionTokens: 0, cachedTokens: 0 });
    expect(usd).toBeCloseTo(p.prompt, 6);
    const comCache = custoEstimadoUsd("claude-sonnet", { promptTokens: 200, completionTokens: 0, cachedTokens: 800 });
    const semCache = custoEstimadoUsd("claude-sonnet", { promptTokens: 1000, completionTokens: 0, cachedTokens: 0 });
    expect(comCache).toBeLessThan(semCache); // leitura de cache custa uma fração do prompt
  });
  it("casa o id real do provedor pelo prefixo; modelo desconhecido cai no Claude padrão e avisa", () => {
    expect(precoDe("claude-sonnet-5-5").preco).toBe(USD_POR_MILHAO["claude-sonnet"]);
    expect(precoDe("anthropic/claude-opus-5-5").preco).toBe(USD_POR_MILHAO["claude-opus"]);
    expect(precoDe("Claude-Haiku-5-5").preco).toBe(USD_POR_MILHAO["claude-haiku"]);
    expect(precoDe("modelo-x")).toEqual({ preco: PRECO_DESCONHECIDO, conhecido: false });
    expect(PRECO_DESCONHECIDO).toBe(USD_POR_MILHAO["claude-sonnet"]);
    // modelo de provedor que saiu não tem mais preço próprio
    for (const m of ["gemini-2.5-flash", "gpt-oss-120b", "glm-4.7-flash"]) expect(precoDe(m).conhecido, m).toBe(false);
  });
});

describe("preco — os nossos modelos", () => {
  it("modelo local e grupo do pool custam 0", () => {
    const u = { promptTokens: 1_000_000, completionTokens: 1_000_000, cachedTokens: 0 };
    for (const m of ["zaeon-local-lfm2", "zaeon-local-coder", "zaeon-pool-lite"]) {
      expect(custoEstimadoUsd(m, u), m).toBe(0);
      expect(precoDe(m).conhecido, m).toBe(true);
    }
  });
  it("custoDoAlvoUsd: a Contabo = 0 seja qual for o nome; anthropic/null = tabela", () => {
    const u = { promptTokens: 1_000_000, completionTokens: 0, cachedTokens: 0 };
    expect(custoDoAlvoUsd("zaeon-local-coder", u, "contabo")).toBe(0);
    expect(custoDoAlvoUsd("claude-haiku-5-5", u, "contabo")).toBe(0);
    expect(custoDoAlvoUsd("claude-haiku-5-5", u, "anthropic")).toBeCloseTo(USD_POR_MILHAO["claude-haiku"].prompt, 6);
    expect(custoDoAlvoUsd("claude-haiku-5-5", u, null)).toBeCloseTo(USD_POR_MILHAO["claude-haiku"].prompt, 6);
  });
});
