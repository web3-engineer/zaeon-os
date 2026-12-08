import { describe, it, expect } from "vitest";
import { ehContinuacao, textoParaRotear } from "./continuacao";

describe("continuação curta", () => {
  it("elipses que dependem da pergunta anterior", () => {
    for (const t of ["e buscar na internet?", "e meiose?", "e em inglês?", "mas e o segundo?", "e se fosse 20%?", "também em pdf?", "e quanto a vírus?"]) {
      expect(ehContinuacao(t), t).toBe(true);
    }
  });

  it("mensagem que se sustenta sozinha, ou saudação, não é continuação", () => {
    for (const t of ["e aí, beleza?", "e aí tudo bem", "o que é meiose?", "explica a fotossíntese", "", "e agora me explica com calma toda a parte de divisão celular"]) {
      expect(ehContinuacao(t), t).toBe(false);
    }
  });
});

describe("textoParaRotear", () => {
  const H = [{ role: "user", text: "voce consegue ler documentos" }, { role: "model", text: "Sim, consigo." }];

  it("o caso do dono: a frase inteira que a pessoa quis dizer", () => {
    expect(textoParaRotear("e buscar na internet?", H)).toBe("voce consegue ler documentos e buscar na internet?");
  });

  it("o histórico que já traz a mensagem atual no fim: ela é pulada", () => {
    expect(textoParaRotear("e meiose?", [{ role: "user", text: "o que é mitose?" }, { role: "model", text: "…" }, { role: "user", text: "e meiose?" }]))
      .toBe("o que é mitose e meiose?");
  });

  it("sem histórico, sem pergunta anterior ou sem elipse: a mensagem como está", () => {
    expect(textoParaRotear("e buscar na internet?", [])).toBe("e buscar na internet?");
    expect(textoParaRotear("e buscar na internet?", undefined)).toBe("e buscar na internet?");
    expect(textoParaRotear("e buscar na internet?", [{ role: "model", text: "Olá!" }])).toBe("e buscar na internet?");
    expect(textoParaRotear("o que é meiose?", H)).toBe("o que é meiose?");
  });

  it("pergunta anterior longa entra cortada (não dilui a continuação)", () => {
    const longa = Array.from({ length: 80 }, (_, i) => `p${i}`).join(" ");
    const r = textoParaRotear("e em inglês?", [{ role: "user", text: longa }]);
    expect(r.split(" ").length).toBe(40 + 3);
    expect(r.endsWith("e em inglês?")).toBe(true);
  });
});
