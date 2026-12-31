import { describe, it, expect } from "vitest";
import { formatPct, corDoAlvo } from "./PoolPainel";

describe("PoolPainel — puros", () => {
  it("formatPct", () => {
    expect(formatPct(null)).toBe("—"); expect(formatPct(66.666)).toBe("66.7%"); expect(formatPct(0)).toBe("0%");
  });
  it("corDoAlvo: pago (Claude; Vertex antigo) em âmbar, nosso servidor e grátis antigos em outras cores", () => {
    expect(corDoAlvo("vertex")).toBe("bg-amber-500");
    expect(corDoAlvo("anthropic")).toBe("bg-amber-500");
    expect(corDoAlvo("contabo")).toBe("bg-teal-500");
    expect(new Set(["gemini-free", "cloudflare", "groq"].map(corDoAlvo)).size).toBe(3);
  });
});
