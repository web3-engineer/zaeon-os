/**
 * lib/llm/ferramentas.test.ts — as ferramentas do app (escritas no dialeto do Gemini) viram `tools` do gateway,
 * e o que o modelo pede volta como chamadas. Aqui fica pinado o que, quebrado, faz o Claude recusar o pedido (400
 * por schema com "OBJECT"/"nullable") ou perder uma chamada (argumento que não parseia).
 */
import { describe, it, expect } from "vitest";
import { chamadasDaResposta, esquemaJson, ferramentasOpenAI } from "./ferramentas";

describe("esquemaJson — dialeto do Gemini → JSON Schema", () => {
  it("tipos em minúsculas, em qualquer profundidade (properties, items)", () => {
    const s = esquemaJson({
      type: "OBJECT",
      properties: { dias: { type: "ARRAY", items: { type: "OBJECT", properties: { hora: { type: "STRING" }, n: { type: "INTEGER" } }, required: ["hora"] } }, ok: { type: "BOOLEAN" } },
      required: ["dias"],
    });
    expect(s).toEqual({
      type: "object",
      properties: { dias: { type: "array", items: { type: "object", properties: { hora: { type: "string" }, n: { type: "integer" } }, required: ["hora"] } }, ok: { type: "boolean" } },
      required: ["dias"],
    });
  });
  it("tira `nullable` e `format: enum` (só o Gemini conhece); mantém description e enum", () => {
    expect(esquemaJson({ type: "STRING", nullable: true, format: "enum", enum: ["a", "b"], description: "d" })).toEqual({ type: "string", enum: ["a", "b"], description: "d" });
  });
  it("tipo desconhecido vira string (não manda lixo pro modelo); propriedade CHAMADA `type` não é confundida", () => {
    expect(esquemaJson({ type: "TYPE_UNSPECIFIED" })).toEqual({ type: "string" });
    expect(esquemaJson({ type: "object", properties: { type: { type: "STRING" } } })).toEqual({ type: "object", properties: { type: { type: "string" } } });
  });
  it("valor que não é objeto passa como veio", () => {
    expect(esquemaJson(undefined)).toBeUndefined(); expect(esquemaJson("x")).toBe("x");
  });
});

describe("ferramentasOpenAI", () => {
  it("formato `tools` do /v1/chat/completions; sem parâmetros = objeto vazio", () => {
    expect(ferramentasOpenAI([{ name: "abrir_sala", description: "abre", parameters: { type: "OBJECT", properties: { sala: { type: "STRING" } } } }, { name: "sem_args" }])).toEqual([
      { type: "function", function: { name: "abrir_sala", description: "abre", parameters: { type: "object", properties: { sala: { type: "string" } } } } },
      { type: "function", function: { name: "sem_args", description: "", parameters: { type: "object", properties: {} } } },
    ]);
  });
});

describe("chamadasDaResposta", () => {
  it("lê tool_calls com argumento em string JSON ou já em objeto", () => {
    expect(chamadasDaResposta({ tool_calls: [
      { function: { name: "studio_generate", arguments: '{"kind":"quiz","topic":"mitose"}' } },
      { function: { name: "open_room", arguments: { sala: "estudos" } } },
    ] })).toEqual([{ nome: "studio_generate", args: { kind: "quiz", topic: "mitose" } }, { nome: "open_room", args: { sala: "estudos" } }]);
  });
  it("argumento quebrado, lista ou vazio → chama com {} (a ferramenta decide); sem nome → ignora", () => {
    expect(chamadasDaResposta({ tool_calls: [
      { function: { name: "a", arguments: "{quebrado" } }, { function: { name: "b", arguments: "[1,2]" } }, { function: { name: "c", arguments: "" } }, { function: { arguments: "{}" } },
    ] })).toEqual([{ nome: "a", args: {} }, { nome: "b", args: {} }, { nome: "c", args: {} }]);
  });
  it("resposta sem tool_calls (texto puro, null, lixo) → lista vazia", () => {
    expect(chamadasDaResposta({ content: "oi" })).toEqual([]); expect(chamadasDaResposta(null)).toEqual([]); expect(chamadasDaResposta({ tool_calls: "x" })).toEqual([]);
  });
});
