/**
 * Pina o infra/litellm.config.yaml lendo como TEXTO (sem lib de yaml): só Claude e modelos locais (dez/2026) — as regras
 * que, violadas, mandam conteúdo ou dinheiro para um provedor que o dono tirou.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { GRUPOS_CLAUDE } from "./modelos";

const yaml = readFileSync(path.resolve(__dirname, "../../infra/litellm.config.yaml"), "utf8");
/** Só as linhas ativas (comentário fora — o GLM comentado não conta). */
const ativas = yaml.split("\n").filter((l) => !/^\s*#/.test(l)).map((l) => l.replace(/\s+#.*$/, ""));

/** Blocos de deployment: model_name → linhas até o próximo "- model_name" ou seção de topo. */
function deployments(): { nome: string; linhas: string[] }[] {
  const out: { nome: string; linhas: string[] }[] = [];
  let atual: { nome: string; linhas: string[] } | null = null;
  for (const l of ativas) {
    const m = /^\s*-\s*model_name:\s*(\S+)/.exec(l);
    if (m) { atual = { nome: m[1], linhas: [] }; out.push(atual); continue; }
    if (/^\S/.test(l)) atual = null;            // general_settings:, litellm_settings:…
    else if (atual) atual.linhas.push(l);
  }
  return out;
}

describe("infra/litellm.config.yaml — Claude + modelos locais (dez/2026)", () => {
  const deps = deployments();
  const pool = deps.filter((d) => d.nome.startsWith("zaeon-pool-"));
  const claude = deps.filter((d) => d.nome.startsWith("claude-"));

  it("os três degraus do Claude existem (= GRUPO_CLAUDE em lib/llm/modelos), pela Anthropic, key só por env", () => {
    expect(claude.map((d) => d.nome).sort()).toEqual([...GRUPOS_CLAUDE].sort());
    const ids = new Set<string>();
    for (const d of claude) {
      const corpo = d.linhas.join("\n");
      expect(corpo, d.nome).toMatch(new RegExp(`model:\\s*anthropic/claude-${d.nome.replace("claude-", "")}-[\\d-]+\\s`));
      expect(corpo, d.nome).toContain("api_key: os.environ/ANTHROPIC_API_KEY");
      expect(corpo, d.nome).not.toMatch(/vertex_ai\/|vertex_credentials|HF_TOKEN|api_base/);
      // estes modelos recusam temperature/top_p/top_k com 400: o gateway tira de quem mandar
      expect(corpo, d.nome).toMatch(/additional_drop_params:\s*\[.*"temperature".*\]/);
      const id = /id:\s*(anthropic-[\w-]+)/.exec(corpo)?.[1];   // prefixo que o ledger lê (lib/llm/pool alvoDe → "anthropic")
      expect(id, d.nome).toBeTruthy(); ids.add(id!);
    }
    expect(ids.size).toBe(claude.length);
  });

  it("o pool é UM grupo, e é o modelo LOCAL: nada de Gemini grátis, Cerebras, Cloudflare, Groq ou GLM", () => {
    expect(pool.map((d) => d.nome)).toEqual(["zaeon-pool-lite"]);
    const corpo = pool[0].linhas.join("\n");
    expect(corpo).toMatch(/model:\s*litellm_proxy\//);
    expect(corpo).toContain("api_base: os.environ/CONTABO_LLM_URL");
    expect(corpo).toContain("api_key: os.environ/CONTABO_LLM_KEY");
    expect(corpo).toMatch(/id:\s*contabo-/);
    for (const d of deps) expect(d.linhas.join("\n"), d.nome).not.toMatch(/model:\s*(gemini|cloudflare|groq|cerebras)\/|GEMINI_FREE_API_KEY|CEREBRAS_API_KEY|CLOUDFLARE_API_KEY|GROQ_API_KEY|ZHIPU_API_KEY/);
  });

  it("nenhuma key literal no arquivo (só os.environ/)", () => {
    for (const l of ativas) {
      const m = /(?:api_key|master_key):\s*(\S+)/.exec(l);
      if (m) expect(m[1], l).toMatch(/^os\.environ\//);
    }
  });

  // as cadeias de fallback: { origem: [destinos] }
  const cadeias = (): Record<string, string[]> => {
    const linha = ativas.find((l) => /^\s*fallbacks:/.test(l))!;
    return Object.assign({}, ...JSON.parse(linha.replace(/^\s*fallbacks:\s*/, "")));
  };
  /** grupos que SAÍRAM em dez/2026 (Google, Hugging Face, OpenAI): não podem voltar ao arquivo */
  const saiu = (n: string) => /^(zaeon-flash|zaeon-pro|zaeon-hf-|zaeon-reserva-google|zaeon-codex|vertex_ai\/)/.test(n);

  it("quedas do Claude: opus → sonnet → haiku, sonnet → haiku; nunca Google, HF nem modelo local", () => {
    const c = cadeias();
    expect(c["claude-opus"]).toEqual(["claude-sonnet", "claude-haiku"]);
    expect(c["claude-sonnet"]).toEqual(["claude-haiku"]);
    expect(c["claude-haiku"]).toBeUndefined();
    expect(c["zaeon-claude"]).toEqual(["claude-haiku"]);
  });

  it("o pool (local) cai no Claude rápido — e em mais nada", () => {
    expect(cadeias()["zaeon-pool-lite"]).toEqual(["claude-haiku"]);
  });

  it("FRONTEIRA: toda origem e todo destino de queda existem, e nenhum é de provedor que saiu", () => {
    const nomes = new Set(deps.map((d) => d.nome));
    for (const [origem, destinos] of Object.entries(cadeias())) {
      for (const n of [origem, ...destinos]) { expect(nomes.has(n), `${origem} → ${n}`).toBe(true); expect(saiu(n), n).toBe(false); }
    }
  });

  it("modelos próprios (Contabo): 4 zaeon-local-*, todos litellm_proxy/ com URL e key só por env, nunca Vertex", () => {
    const locais = deps.filter((d) => d.nome.startsWith("zaeon-local-"));
    expect(locais.map((d) => d.nome).sort()).toEqual(["zaeon-local-coder", "zaeon-local-embed", "zaeon-local-lfm2", "zaeon-local-rerank"]);
    for (const d of locais) {
      const corpo = d.linhas.join("\n");
      expect(corpo, d.nome).toMatch(/model:\s*litellm_proxy\//);
      expect(corpo, d.nome).toContain("api_base: os.environ/CONTABO_LLM_URL");
      expect(corpo, d.nome).toContain("api_key: os.environ/CONTABO_LLM_KEY");
      expect(corpo, d.nome).toMatch(/id:\s*contabo-/);
      expect(corpo, d.nome).not.toMatch(/vertex_ai\/|vertex_credentials/);
    }
  });

  it("modelos próprios fora de qualquer fallback (CPU lento: quem chama escolhe pelo nome)", () => {
    const linha = ativas.find((l) => /^\s*fallbacks:/.test(l));
    expect(linha).not.toMatch(/zaeon-local-/);
  });
  it("o arquivo INTEIRO só tem Anthropic e os nossos modelos: nenhum grupo do Google, do Hugging Face ou da OpenAI", () => {
    expect(deps.map((d) => d.nome).sort()).toEqual([
      "claude-haiku", "claude-opus", "claude-sonnet", "zaeon-claude",
      "zaeon-local-coder", "zaeon-local-embed", "zaeon-local-lfm2", "zaeon-local-rerank", "zaeon-pool-lite",
    ]);
    expect(deps.filter((d) => saiu(d.nome))).toEqual([]);
    for (const d of deps) {
      const corpo = d.linhas.join("\n");
      expect(corpo, d.nome).toMatch(/model:\s*(anthropic|litellm_proxy)\//);
      expect(corpo, d.nome).not.toMatch(/vertex|GOOGLE_|GEMINI_|HF_TOKEN|huggingface|OPENAI_API_KEY|openai\//i);
    }
    // nem nas linhas ativas fora dos grupos (quedas, ajustes)
    expect(ativas.join("\n")).not.toMatch(/vertex_ai|zaeon-flash|zaeon-pro\b|zaeon-hf-|zaeon-codex|zaeon-reserva-google|huggingface|GOOGLE_CREDENTIALS/);
  });
});
