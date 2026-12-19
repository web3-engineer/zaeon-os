import { describe, expect, it } from "vitest";
import { CHECAGEM_AULA_SYSTEM, ROTEIRO_AULA_SYSTEM, limparRoteiroAula, promptRoteiroAula, textoParaRoteiro } from "./roteiroAula";
import type { Roteiro } from "@/lib/videodoc/roteiro";

const slide = (titulo: string, falas: string[]) => ({ titulo, topicos: [{ id: "t1", texto: "x" }], frases: falas.map((fala) => ({ fala, legenda: fala, alvo: "t1" })) });

describe("roteiro de AULA (não de documento) — laboratório dez/2026", () => {
  it("o pedido fala de aula, nunca de documento, e proíbe a fala sobre o próprio vídeo", () => {
    expect(ROTEIRO_AULA_SYSTEM).toMatch(/aula/i);
    expect(ROTEIRO_AULA_SYSTEM).not.toMatch(/DOCUMENTO/);
    expect(ROTEIRO_AULA_SYSTEM).toMatch(/"neste slide"/);
    expect(CHECAGEM_AULA_SYSTEM).toMatch(/estudos mostram/i);
    const p = promptRoteiroAula({ titulo: "Backpropagation", tema: "Deep Learning", texto: "A regra da cadeia." });
    expect(p).toContain("AULA: Backpropagation");
    expect(p).toContain("Tema do estudo: Deep Learning");
    expect(p).not.toMatch(/DOCUMENTO/);
  });

  it("o texto que vai pro roteiro perde as referências, o 'para ir além', o quiz e os números de citação", () => {
    const t = textoParaRoteiro("## Ideia\nA atenção [2, 4] relaciona tudo [7].\n\n## Referências\n1. Vaswani\n\n## Para ir além\n- X\n\n---\n\n<!-- Quiz -->\n# Quiz\n1. ?");
    expect(t).toBe("## Ideia\nA atenção relaciona tudo.");
  });

  it("tira a fala sobre o meio (documento/slide/texto) e a estatística sem fonte; slide que esvazia sai", () => {
    const r: Roteiro = {
      titulo: "Integração Contínua",
      slides: [
        slide("Visão geral do documento", ["Este documento apresenta a integração contínua.", "Neste slide vamos ver por que importa."]),
        slide("A ideia central", ["Pense numa esteira de fábrica.", "Estudos mostram que CI reduz defeitos em até cinquenta por cento."]),
        slide("Como funciona", ["O push dispara o pipeline.", "Os testes rodam em cada commit."]),
        slide("O que levar", ["Comece com um workflow simples."]),
      ],
    };
    const l = limparRoteiroAula(r)!;
    expect(l.slides.map((s) => s.titulo)).toEqual(["A ideia central", "Como funciona", "O que levar"]);
    expect(l.slides[0]!.frases.map((f) => f.fala)).toEqual(["Pense numa esteira de fábrica."]);
  });

  it("título de slide com 'documento' perde a palavra; se sobrar menos de 3 slides, null", () => {
    const r: Roteiro = { titulo: "T", slides: [slide("Visão geral", ["Este texto fala de X."]), slide("B", ["ok"])] };
    expect(limparRoteiroAula(r)).toBeNull();
    const r2: Roteiro = { titulo: "T", slides: [slide("O problema do documento", ["Sem ajuste, a rede erra."]), slide("B", ["ok"]), slide("C", ["ok"])] };
    expect(limparRoteiroAula(r2)!.slides[0]!.titulo).toBe("O problema");
  });
});
