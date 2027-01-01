import { describe, it, expect } from "vitest";
import { GRUPOS_CLAUDE, MODELO_PADRAO, MODELO_PROFUNDO, MODELO_RAPIDO, chaveLocal, degrauDoModelo, ehModeloLocal, ehModeloPool, ehNomeClaude, grupoDoDegrau, grupoDoModelo, modeloSoLocal, nomeClaude, soLocalLigado } from "./modelos";

describe("lib/llm/modelos — só local e Claude", () => {
  it("três degraus do Claude, com os nomes de grupo do gateway", () => {
    expect([MODELO_RAPIDO, MODELO_PADRAO, MODELO_PROFUNDO]).toEqual(["claude-haiku", "claude-sonnet", "claude-opus"]);
    expect(GRUPOS_CLAUDE).toEqual(["claude-haiku", "claude-sonnet", "claude-opus"]);
  });
  it("nomes ANTIGOS (Google, Hugging Face, apelidos do gateway) viram o degrau equivalente do Claude", () => {
    const esperado: Record<string, string> = {
      "": "claude-sonnet",
      "gemini-2.5-flash": "claude-sonnet", "gemini-3.5-flash": "claude-sonnet", "zaeon-flash": "claude-sonnet", "zaeon-hf-flash": "claude-sonnet",
      "openai/gpt-oss-120b": "claude-sonnet", "vertex_ai/gemini-3.5-flash": "claude-sonnet",
      "gemini-3.5-flash-lite": "claude-haiku", "gemini-2.5-flash-lite": "claude-haiku", "zaeon-reserva-google": "claude-haiku",
      "gemini-2.5-pro": "claude-opus", "zaeon-pro": "claude-opus", "zaeon-hf-pro": "claude-opus", "vertex_ai/gemini-2.5-pro": "claude-opus", "moonshotai/Kimi-K3.1-Pro": "claude-opus",
    };
    for (const [antigo, grupo] of Object.entries(esperado)) expect(grupoDoModelo(antigo, {}), antigo || "(vazio)").toBe(grupo);
    expect(grupoDoModelo(undefined, {})).toBe("claude-sonnet");
    // variável antiga do Google que sobrou no ambiente não muda nada
    expect(grupoDoModelo("meu-modelo-custom", { GEMINI_MODEL_PRO: "meu-modelo-custom" })).toBe("claude-sonnet");
  });
  it("NENHUM nome pedido sai do envelope como modelo de outro provedor", () => {
    for (const m of ["gemini-2.5-flash", "gemini-2.5-pro", "gpt-4o", "zaeon-hf-pro", "zaeon-codex", "deepseek-chat", "llama-3.3-70b", "qualquer coisa", ""]) {
      const g = grupoDoModelo(m, {});
      expect(ehNomeClaude(g) || ehModeloLocal(g) || ehModeloPool(g), `${m} → ${g}`).toBe(true);
    }
  });
  it("local e pool passam como vieram (quem pediu o local quer o local); o Claude também", () => {
    for (const m of ["zaeon-local-lfm2", "zaeon-local-coder", "zaeon-pool-lite", "claude-haiku", "zaeon-claude", "claude-sonnet-5-5"]) expect(grupoDoModelo(m, {})).toBe(m);
    expect(ehModeloLocal("zaeon-local-embed")).toBe(true); expect(ehModeloLocal("claude-haiku")).toBe(false);
    expect(ehModeloPool("zaeon-pool-lite")).toBe(true); expect(ehModeloPool("zaeon-flash")).toBe(false); expect(ehModeloPool(undefined)).toBe(false);
  });
  it("CLAUDE_MODELO_* troca o grupo de um degrau sem deploy de código — inclusive pra quem pede o nome do degrau", () => {
    const env = { CLAUDE_MODELO_PADRAO: "claude-sonnet-novo", CLAUDE_MODELO_RAPIDO: "  " };
    expect(grupoDoDegrau("padrao", env)).toBe("claude-sonnet-novo");
    expect(grupoDoDegrau("rapido", env)).toBe("claude-haiku");   // vazio = ausente
    expect(grupoDoModelo("claude-sonnet", env)).toBe("claude-sonnet-novo");
    expect(grupoDoModelo("gemini-2.5-flash", env)).toBe("claude-sonnet-novo");
  });
  it("degrauDoModelo: 'pro' só como palavra (não casa 'projeto' nem 'processo')", () => {
    expect(degrauDoModelo("claude-opus")).toBe("profundo");
    expect(degrauDoModelo("claude-haiku-5-5")).toBe("rapido");
    expect(degrauDoModelo("zaeon-projeto", {})).toBe("padrao");
    expect(degrauDoModelo("processo-x", {})).toBe("padrao");
  });
  it("chaveLocal: GATEWAY_KEY_LOCAL > GATEWAY_MASTER_KEY; nomeClaude pra tela", () => {
    expect(chaveLocal({ GATEWAY_MASTER_KEY: "m" })).toBe("m");
    expect(chaveLocal({ GATEWAY_MASTER_KEY: "m", GATEWAY_KEY_LOCAL: "l" })).toBe("l");
    expect(chaveLocal({})).toBeNull();
    expect(nomeClaude("claude-sonnet-5-5")).toBe("Claude Sonnet");
    expect(nomeClaude("anthropic/claude-opus-5-5")).toBe("Claude Opus");
    expect(nomeClaude("gemini-2.5-pro")).toBeNull();
    expect(nomeClaude("opus-de-outro")).toBeNull();
  });
});

describe("lib/llm/modelos — tudo local (LLM_SO_LOCAL)", () => {
  const on = { LLM_SO_LOCAL: "1" };
  it("desligada por padrão; liga com 1/on/true/sim", () => {
    expect(soLocalLigado({})).toBe(false); expect(soLocalLigado({ LLM_SO_LOCAL: "0" })).toBe(false);
    for (const v of ["1", "on", "TRUE", "sim"]) expect(soLocalLigado({ LLM_SO_LOCAL: v })).toBe(true);
  });
  it("ligada, todo degrau, todo nome do Claude e todo nome antigo viram o modelo local; nem o override do degrau escapa", () => {
    for (const d of ["rapido", "padrao", "profundo"] as const) expect(grupoDoDegrau(d, { ...on, CLAUDE_MODELO_PROFUNDO: "claude-opus-x" })).toBe("zaeon-local-lfm2");
    for (const m of ["claude-sonnet", "claude-opus-5-5", "zaeon-claude", "anthropic/claude-haiku", "gemini-2.5-flash", "zaeon-hf-pro", ""]) expect(ehModeloLocal(grupoDoModelo(m, on))).toBe(true);
    expect(grupoDoModelo("zaeon-local-coder", on)).toBe("zaeon-local-coder");
  });
  it("o modelo da chave troca por env, mas só para outro modelo local", () => {
    expect(modeloSoLocal({ ...on, LLM_SO_LOCAL_MODELO: "zaeon-local-coder" })).toBe("zaeon-local-coder");
    expect(modeloSoLocal({ ...on, LLM_SO_LOCAL_MODELO: "claude-opus" })).toBe("zaeon-local-lfm2");
  });
  it("desligada, nada muda", () => {
    expect(grupoDoDegrau("padrao", {})).toBe(MODELO_PADRAO); expect(grupoDoModelo("claude-opus-5-5", {})).toBe("claude-opus-5-5");
  });
});
