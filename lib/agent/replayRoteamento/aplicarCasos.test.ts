import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { aplicar, aplicarCasos, formatarCasos } from "../../../scripts/revisao-roteamento/aplicar-propostas.mjs";
import { validarCasos, type Caso } from "./replay";

// O PR da revisão noturna leva o exemplo pro kNN E o caso pro replay: a troca confirmada não desanda depois.
describe("aplicar-propostas: exemplo aprendido vira caso de replay", () => {
  const propostas = [
    { intent: "sobre_a_aura", exemplo: "você consegue pesquisar na web?", cue: "capacidade", confianca: "alta", intentAntes: "pesquisar_fontes" },
    { intent: "explicar_conceito", exemplo: "o que é osmose?", cue: "conceito", confianca: "media" },
  ];

  it("cada proposta que entrou no kNN vira um caso, com a intenção de prod em naoPode", () => {
    const { novas } = aplicar({ exemplos: [] }, propostas, "2026-12-09");
    const r = aplicarCasos({ _leia: "x", casos: [] }, novas, "2026-12-09");
    expect(r.casos).toEqual([
      { id: "noite-2026-12-09-1", mensagem: "você consegue pesquisar na web?", esperado: "sobre_a_aura", naoPode: ["pesquisar_fontes"], origem: "revisão noturna 2026-12-09" },
      { id: "noite-2026-12-09-2", mensagem: "o que é osmose?", esperado: "explicar_conceito", origem: "revisão noturna 2026-12-09" },
    ]);
    expect(validarCasos(r.casos)).toEqual([]);
  });

  it("exemplo que já estava no kNN não gera caso; mensagem repetida nem id repetido", () => {
    const { novas, entraram } = aplicar({ exemplos: [{ intent: "sobre_a_aura", exemplo: "Você consegue pesquisar na web?" }] }, propostas, "d");
    expect(entraram).toBe(1);
    const r = aplicarCasos({ casos: [{ id: "noite-d-1", mensagem: "outra", esperado: "conversa" }, { id: "y", mensagem: "O que é osmose?", esperado: "conversa" }] }, novas, "d");
    expect(r.casos).toHaveLength(2);
  });

  it("o formato do casos.json (um caso por linha) é o que o script escreve", () => {
    const arq = join(__dirname, "casos.json");
    const texto = readFileSync(arq, "utf8");
    expect(formatarCasos(JSON.parse(texto))).toBe(texto);
    const comAspas = { casos: [{ id: "q", mensagem: 'diz "oi": tchau, "x"', esperado: "conversa" } as unknown as Caso] };
    expect(JSON.parse(formatarCasos(comAspas))).toEqual(comAspas);
  });
});
