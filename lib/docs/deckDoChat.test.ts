import { describe, expect, it } from "vitest";
import { lerDeck } from "./deckDoChat";
import { MAX_PONTOS, partesDoPptx, pptxBytes } from "@/lib/estudo/slides";

const DECK = JSON.stringify([{ titulo: "As vendas caíram 20%", conteudo: "Relatório do trimestre" }, { titulo: "Três causas explicam a queda", conteudo: "- preço\n- 2) estoque\n• entrega" }, { titulo: "O próximo passo é rever o preço", conteudo: "" }]);

describe("deck escrito no chat", () => {
  it("reconhece o array da skill de slides: o primeiro vira capa, os outros lista, marcadores saem", () => {
    const d = lerDeck(DECK)!;
    expect(d.titulo).toBe("As vendas caíram 20%"); expect(d.cortados).toBe(0);
    expect(d.slides).toEqual([{ tipo: "capa", titulo: "As vendas caíram 20%", sub: "Relatório do trimestre", pontos: [] }, { tipo: "lista", titulo: "Três causas explicam a queda", pontos: ["preço", "estoque", "entrega"] }, { tipo: "lista", titulo: "O próximo passo é rever o preço", pontos: [] }]);
    expect(lerDeck(JSON.stringify({ slides: [{ title: "A", content: ["x", "y"] }, { title: "B", content: "z" }] }))!.slides[1]).toEqual({ tipo: "lista", titulo: "B", pontos: ["z"] });
  });

  it("não é deck: JSON qualquer, um slide só, item sem título, texto quebrado", () => {
    for (const x of ["", "oi", "{", '{"a":1}', "[1,2,3]", JSON.stringify([{ titulo: "só um" }]), JSON.stringify([{ titulo: "A" }, { conteudo: "sem título" }]), JSON.stringify([{ titulo: "A" }, null])]) expect(lerDeck(x), x).toBeNull();
  });

  it("corta ponto a mais e conta; o resultado entra no escritor de PPTX que já existe", async () => {
    const d = lerDeck(JSON.stringify([{ titulo: "Capa" }, { titulo: "Muitos", conteudo: Array.from({ length: MAX_PONTOS + 3 }, (_, i) => `ponto ${i + 1}`).join("\n") }]))!;
    expect(d.slides[1].pontos).toHaveLength(MAX_PONTOS); expect(d.cortados).toBe(3);
    expect(Object.keys(partesDoPptx(d.slides, { titulo: d.titulo })).filter((k) => /slides\/slide\d+\.xml$/.test(k))).toHaveLength(2);
    const bytes = await pptxBytes(d.slides, Date.UTC(2027, 0, 1), { titulo: d.titulo });
    expect(bytes[0]).toBe(0x50); expect(bytes[1]).toBe(0x4b); expect(bytes.length).toBeGreaterThan(1000);
  });
});
