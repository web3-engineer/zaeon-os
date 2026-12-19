import { describe, expect, it } from "vitest";
import { MAX_CHAVE, licoesChave } from "./chave";

const fase = (titulo: string, licoes: { titulo: string; objetivo?: string; chave?: boolean }[]) => ({ titulo, licoes });

describe("licoesChave — a introdução + os conceitos mais difíceis do ESTUDO INTEIRO (até 5)", () => {
  it("a introdução sempre entra; as marcadas entram na ordem da trilha, várias na mesma fase se for o caso", () => {
    const r = licoesChave([
      fase("Fundamento", [{ titulo: "Introdução: Deep Learning" }, { titulo: "Redes Neurais", chave: true }, { titulo: "Backprop", chave: true }]),
      fase("Prova de conceito", [{ titulo: "MLP no MNIST" }, { titulo: "Overfitting", chave: true }]),
      fase("Produto", [{ titulo: "Testes" }]),
    ]);
    expect([...r]).toEqual(["Introdução: Deep Learning", "Redes Neurais", "Backprop", "Overfitting"]);
  });

  it("lição de ferramenta, processo ou entrega nunca ganha vídeo, mesmo marcada (laboratório dez/2026: CI e testes ganharam)", () => {
    const r = licoesChave([
      fase("Fundamento", [{ titulo: "Introdução: Deep Learning" }, { titulo: "Arquiteturas Clássicas", chave: true }]),
      fase("Produto", [{ titulo: "Testes Automatizados", chave: true }, { titulo: "Documentação e Guia de Uso", chave: true }]),
      fase("Final", [{ titulo: "Integração Contínua", chave: true }, { titulo: "Deploy em Cloud", chave: true }, { titulo: "Relatório Final", chave: true }, { titulo: "Demo Público", chave: true }]),
    ]);
    expect([...r]).toEqual(["Introdução: Deep Learning", "Arquiteturas Clássicas"]);
  });

  it("teto de 5 (a intro + 4)", () => {
    const r = licoesChave([fase("F", [{ titulo: "Introdução: T" }, ...["a", "b", "c", "d", "e", "f"].map((t) => ({ titulo: t, chave: true }))])]);
    expect(MAX_CHAVE).toBe(5);
    expect([...r]).toEqual(["Introdução: T", "a", "b", "c", "d"]);
  });

  it("sem nenhuma marca: os 2 objetivos mais longos das duas primeiras fases (onde mora a teoria)", () => {
    const r = licoesChave([
      fase("Fundamento", [{ titulo: "Introdução: X", objetivo: "um objetivo muito, muito, muito longo mesmo" }, { titulo: "A", objetivo: "curto" }, { titulo: "B", objetivo: "um pouco mais longo" }]),
      fase("Prova de conceito", [{ titulo: "C", objetivo: "o mais longo de todos sem contar a introdução" }]),
      fase("Produto", [{ titulo: "D", objetivo: "um objetivo enorme, enorme, enorme, enorme, enorme, enorme" }]),
    ]);
    expect([...r]).toEqual(["Introdução: X", "B", "C"]);
  });

  it("sem introdução e sem marca não quebra; fase vazia não quebra", () => {
    expect([...licoesChave([fase("F1", []), fase("F2", [{ titulo: "a", objetivo: "x" }])])]).toEqual(["a"]);
  });
});

describe("licoesChave — o filtro de processo não pega conceito parecido", () => {
  it("Democracia, Representação e Relatório de Brundtland continuam podendo ter vídeo", () => {
    const r = licoesChave([fase("F", [{ titulo: "Democracia ateniense", chave: true }, { titulo: "Representação do conhecimento", chave: true }, { titulo: "O Relatório Brundtland", chave: true }])]);
    expect([...r]).toEqual(["Democracia ateniense", "Representação do conhecimento", "O Relatório Brundtland"]);
  });
});
