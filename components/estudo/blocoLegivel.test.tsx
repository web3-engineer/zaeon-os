import { describe, it, expect } from "vitest";
import { blocoEmMarkdown } from "./blocoLegivel";

describe("blocoEmMarkdown", () => {
  it("guia: resumo, conceitos e revisão", () => {
    const md = blocoEmMarkdown({ studioKind: "guide", title: "Guia", data: { resumo: "R", conceitos: [{ termo: "T", definicao: "D" }], revisao: ["x"] } });
    expect(md).toBe("## Guia\n\nR\n\n- **T**: D\n\n- x");
  });
  it("faq, cartões, linha do tempo e podcast", () => {
    expect(blocoEmMarkdown({ studioKind: "faq", data: { faq: [{ q: "P?", a: "R." }] } })).toBe("**P?**\n\nR.");
    expect(blocoEmMarkdown({ studioKind: "flashcards", data: { cards: [{ front: "F", back: "V" }] } })).toBe("- **F**: V");
    expect(blocoEmMarkdown({ studioKind: "timeline", data: { events: [{ when: "1900", title: "T", detail: "D" }] } })).toBe("- **1900** T: D");
    expect(blocoEmMarkdown({ studioKind: "podcast", data: { transcript: [{ speaker: "Ana", text: "Oi" }] } })).toBe("**Ana**: Oi");
  });
  it("formato que não conheço: só o título (ou o texto, se for texto)", () => {
    expect(blocoEmMarkdown({ studioKind: "x", title: "T", data: { n: 1 } })).toBe("## T");
    expect(blocoEmMarkdown({ studioKind: "x", data: "texto" })).toBe("texto");
  });
});
