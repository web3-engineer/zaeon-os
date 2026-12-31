import { describe, expect, it } from "vitest";
import { infograficoDoEstudo, numerosDoEstudo, quebrar, tempoEmPalavras } from "./infografico";
import type { ResumoDoEstudo } from "./resultado";

const lic = (feita: boolean) => ({ id: "l", numero: "1", titulo: "t", feita, aberta: feita, vistos: 0, total: 1, seg: 0, topicos: [], perguntas: [] });
const r = (o: Partial<ResumoDoEstudo> = {}): ResumoDoEstudo => ({ fases: [{ id: "a", titulo: "Forças & <vetores>", licoes: [lic(true), lic(false)] }, { id: "b", titulo: "Energia", licoes: [lic(true)] }], licoes: 3, feitas: 2, seg: 3900, respondidas: 8, dePrimeira: 6, ...o });

describe("infográfico do estudo", () => {
  it("quebra texto sem estourar e marca o que sobrou", () => {
    expect(quebrar("um dois três quatro cinco", 9, 3)).toEqual(["um dois", "três", "quatro…"]);
    expect(quebrar("palavramuitolongademais", 8, 2)).toEqual(["palavra…"]);
    expect(tempoEmPalavras(20)).toBe("menos de 1 min"); expect(tempoEmPalavras(3900)).toBe("1 h 05"); expect(tempoEmPalavras(600)).toBe("10 min");
  });
  it("os números só entram quando existem", () => {
    expect(numerosDoEstudo(r())).toEqual([{ valor: "2 de 3", rotulo: "lições feitas" }, { valor: "75%", rotulo: "de acerto de primeira" }, { valor: "8", rotulo: "perguntas respondidas" }, { valor: "1 h 05", rotulo: "de estudo" }]);
    expect(numerosDoEstudo(r({ respondidas: 0, dePrimeira: 0, seg: 0, licoes: 1, feitas: 0 }))).toEqual([{ valor: "0 de 1", rotulo: "lição feita" }]);
  });
  it("SVG com título escapado, barra na proporção, e corte de partes demais", () => {
    const s = infograficoDoEstudo('Física "1" <b>', r(), { autor: "Ana", data: "31/12/2026" });
    expect(s.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
    expect(s).toContain("Física &quot;1&quot; &lt;b&gt;"); expect(s).toContain("1. Forças &amp; &lt;vetores&gt;"); expect(s).not.toContain("<b>");
    expect(s).toContain('width="352" height="10" rx="5" fill="#0a7d8c"'); expect(s).toContain("1 de 2 lições"); expect(s).toContain("1 de 1 lição");
    expect(s).toContain("Ana, 31/12/2026");
    const muitas = infograficoDoEstudo("X", r({ fases: Array.from({ length: 10 }, (_, i) => ({ id: String(i), titulo: `Parte ${i}`, licoes: [lic(false)] })) }));
    expect(muitas).toContain("8. Parte 7"); expect(muitas).not.toContain("9. Parte 8"); expect(muitas).toContain("e mais 2 partes");
  });
});
