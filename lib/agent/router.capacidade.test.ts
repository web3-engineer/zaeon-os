import { describe, it, expect, vi } from "vitest";

// Revisão do PR #932: a pergunta sobre a Aura não pode esperar embedding (2,5 s) nem modelo (8 s) — a regra decide antes.
const gemini = vi.fn(async () => ({ intent: "pesquisar_fontes" }));
vi.mock("@/lib/scholar/gemini", () => ({ geminiJson: (...a: any[]) => gemini(...(a as [])) }));
const voto = vi.fn();
vi.mock("./roteadorKnn", () => ({ modoKnn: () => { voto(); return "on"; } }));

import { classify } from "./router";

describe("classify: pergunta de capacidade decide sem rede", () => {
  it("nem kNN nem modelo são chamados", async () => {
    const r = await classify("você consegue ler pdf?", {});
    expect(r).toMatchObject({ intent: "sobre_a_aura", via: "heuristica" });
    expect(gemini).not.toHaveBeenCalled();
    expect(voto).not.toHaveBeenCalled();
  });

  it("pedido com tema segue o caminho normal (o modelo é consultado)", async () => {
    voto.mockClear();
    await classify("me passa fontes sobre ansiedade", {});
    expect(voto).toHaveBeenCalled();
  });
});
