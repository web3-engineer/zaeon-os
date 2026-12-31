import { describe, it, expect } from "vitest";
import { MODELOS_CHAT, MODELO_PADRAO, modeloDoId, nomeDoModeloServido, viaGateway } from "./modelos";

describe("catálogo de modelos do chat", () => {
  it("só Claude no seletor; padrão = Claude Sonnet", () => {
    expect(MODELOS_CHAT.map((m) => m.id)).toEqual(["claude-sonnet", "claude-haiku", "claude-opus"]);
    expect(MODELO_PADRAO).toBe("claude-sonnet");
    for (const m of MODELOS_CHAT) { expect(m.provedor).toBe("anthropic"); expect(m.grupo).toBe(m.id); }   // grupo = model_name no litellm-config
  });
  it("o Claude usa o HARNESS inteiro: nenhum modelo do catálogo vai pelo caminho enxuto", () => {
    for (const m of MODELOS_CHAT) expect(viaGateway(m)).toBe(false);
    expect(viaGateway(null)).toBe(false);
    expect(viaGateway({ ...MODELOS_CHAT[0], provedor: "zaeon", grupo: "zaeon-local-lfm2" })).toBe(true);   // se um local voltar ao catálogo
  });
  it("só aceita id do catálogo (nome solto do cliente e id antigo guardado no aparelho = null)", () => {
    expect(modeloDoId("claude-opus")?.grupo).toBe("claude-opus");
    for (const id of ["gemini-3.5-flash", "gemini-2.5-pro", "zaeon-qwen30", "gpt-4o", "claude-3", 42]) expect(modeloDoId(id)).toBeNull();
  });
  it("nome de quem respondeu, a partir do que o servidor usou", () => {
    expect(nomeDoModeloServido("claude-opus")).toBe("Claude Opus");   // grupo → nome
    expect(nomeDoModeloServido("claude-sonnet-5-5", "anthropic")).toBe("Claude Sonnet");   // o id real que o gateway devolve
    expect(nomeDoModeloServido("claude-haiku-5-5", "anthropic")).toBe("Claude Haiku");
    expect(nomeDoModeloServido("zaeon-local-qwen30", "contabo")).toBe("qwen30 · local");
    expect(nomeDoModeloServido("openai/gpt-oss-120b", "huggingface")).toBe("gpt-oss-120b");   // linha antiga do ledger
    expect(nomeDoModeloServido("", null)).toBe("?");
  });
});
