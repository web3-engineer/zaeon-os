import { describe, it, expect } from "vitest";
import { alvoDe, poolConfigurado, ehModeloPool, MODELO_POOL, GRUPOS_POOL, TETOS_DIA } from "./pool";

describe("alvoDe", () => {
  it("header x-litellm-model-id (model_info.id) vence o corpo", () => {
    expect(alvoDe("gemini-2.5-flash-lite", "cloudflare")).toBe("cloudflare");
    expect(alvoDe("qualquer", "groq")).toBe("groq");
  });
  it("header desconhecido (hash/vertex-flash) → pelo model do corpo", () => {
    expect(alvoDe("gemini-2.5-flash", "vertex-flash")).toBe("vertex");
    expect(alvoDe("gemini-2.5-flash-lite", "a1b2c3")).toBe("gemini-free");
  });
  it("os 5 formatos pelo model do corpo", () => {
    expect(alvoDe("gemini-2.5-flash-lite")).toBe("gemini-free");
    expect(alvoDe("gemini/gemini-2.5-flash-lite")).toBe("gemini-free");
    expect(alvoDe("gemini/gemini-3.5-flash-lite")).toBe("gemini-free"); // o modelo atual do pool (litellm.config.yaml)
    expect(alvoDe("gemini-3.5-flash")).toBe("vertex"); // o flash cheio NÃO é do pool
    expect(alvoDe("zaeon-local-coder", "contabo-coder")).toBe("contabo"); // header do gateway
    expect(alvoDe("zaeon-local-embed")).toBe("contabo");                  // chamada que falhou antes do header
    expect(alvoDe("litellm_proxy/qwen3-coder")).toBe("contabo");
    expect(alvoDe("@cf/meta/llama-3.1-8b-instruct")).toBe("cloudflare");
    expect(alvoDe("openai/gpt-oss-20b")).toBe("groq");
    expect(alvoDe("gpt-oss-20b")).toBe("groq");
    expect(alvoDe("llama-3.1-8b-instant")).toBe("groq");
    expect(alvoDe("glm-4.7-flash")).toBe("glm");
    expect(alvoDe("gemini-2.5-flash")).toBe("vertex");
    expect(alvoDe("gemini-2.5-pro")).toBe("vertex");
  });
  it("flash-lite pelo VERTEX continua vertex (é pago)", () => {
    expect(alvoDe("vertex_ai/gemini-2.5-flash-lite")).toBe("vertex");
  });
  it("o próprio grupo do pool (chamada que falhou antes do header) → contabo: o pool hoje é o modelo local", () => {
    expect(alvoDe(MODELO_POOL)).toBe("contabo");
    expect(alvoDe("lfm2-8b", "contabo-pool-lfm2")).toBe("contabo");
  });
  it("Claude: pelo header do gateway (anthropic-*) ou pelo nome do modelo", () => {
    expect(alvoDe("claude-haiku-5-5", "anthropic-haiku")).toBe("anthropic");
    expect(alvoDe("qualquer", "anthropic-sonnet-chat")).toBe("anthropic");
    for (const m of ["claude-sonnet", "claude-opus-5-5", "anthropic/claude-haiku-5-5", "zaeon-claude"]) expect(alvoDe(m), m).toBe("anthropic");
    // o pool caiu no Claude rápido (fallback do gateway): quem serviu foi a Anthropic, não a Contabo
    expect(alvoDe("claude-haiku-5-5", "anthropic-haiku")).not.toBe("contabo");
  });
  it("vazio/null → vertex", () => {
    expect(alvoDe(null)).toBe("vertex");
    expect(alvoDe("")).toBe("vertex");
  });
});

describe("poolConfigurado", () => {
  it("lê UMA env por provedor; vazio/espaço não conta", () => {
    expect(poolConfigurado({})).toEqual([]);
    expect(poolConfigurado({ GEMINI_FREE_API_KEY: "k", GROQ_API_KEY: "  " })).toEqual(["gemini-free"]);
    expect(poolConfigurado({ GEMINI_FREE_API_KEY: "k", CLOUDFLARE_API_KEY: "c", CLOUDFLARE_ACCOUNT_ID: "a", GROQ_API_KEY: "g" })).toEqual(["gemini-free", "cloudflare", "groq"]);
  });
  it("Cloudflare exige key E account id", () => {
    expect(poolConfigurado({ CLOUDFLARE_API_KEY: "c" })).toEqual([]);
  });
  it("GLM só com ZHIPU_API_KEY", () => {
    expect(poolConfigurado({ ZHIPU_API_KEY: "z" })).toEqual(["glm"]);
  });
});

describe("pool — constantes", () => {
  it("ehModeloPool só para zaeon-pool-*", () => {
    expect(ehModeloPool(MODELO_POOL)).toBe(true);
    expect(ehModeloPool("zaeon-flash")).toBe(false);
    expect(ehModeloPool("gemini-2.5-flash-lite")).toBe(false);
    expect(ehModeloPool(undefined)).toBe(false);
  });
  it("um grupo só no pool (o local); os tetos dos provedores antigos ficam para ler o ledger antigo", () => {
    expect(GRUPOS_POOL).toEqual(["zaeon-pool-lite"]);
    expect(alvoDe("cerebras/gpt-oss-120b", "cerebras")).toBe("cerebras");   // linha antiga
    expect(TETOS_DIA.groq).toEqual({ unidade: "tokens/min", teto: 8_000, renova: "min" });
    expect(TETOS_DIA["gemini-free"].renova).toBe("dia");
  });
});
