import { describe, expect, it } from "vitest";
import { mencaoNoFim, semMencao, sugerirArquivos } from "./mencaoDeArquivo";

const bib = [{ id: "1", title: "Entropia e informação" }, { id: "2", title: "Artigo sobre redes neurais" }, { id: "3", title: "A arte da guerra" }, { id: "4", title: "  " }, { id: "1", title: "repetido" }];

describe("citar um arquivo com @", () => {
  it("acha a menção só no fim, no começo ou depois de espaço; e-mail não é menção", () => {
    expect(mencaoNoFim("@art")).toEqual({ termo: "art", inicio: 0 });
    expect(mencaoNoFim("resuma @")).toEqual({ termo: "", inicio: 7 });
    expect(mencaoNoFim("fale com ana@exemplo")).toBeNull(); expect(mencaoNoFim("@art e depois")).toBeNull(); expect(mencaoNoFim(`@${"x".repeat(41)}`)).toBeNull();
  });
  it("sugere sem ligar para acento nem caixa, começo de palavra antes de meio, sem repetir nem título vazio", () => {
    expect(sugerirArquivos("ART", bib).map((a) => a.id)).toEqual(["2", "3"]);
    expect(sugerirArquivos("informacao", bib).map((a) => a.id)).toEqual(["1"]);
    expect(sugerirArquivos("eur", bib).map((a) => a.id)).toEqual(["2"]);
    expect(sugerirArquivos("", bib).map((a) => a.id)).toEqual(["1", "2", "3"]);
    expect(sugerirArquivos("", bib, 2)).toHaveLength(2); expect(sugerirArquivos("zzz", bib)).toEqual([]);
  });
  it("escolher tira a menção do texto e mantém o resto", () => {
    expect(semMencao("resuma o capítulo 2 de @entr")).toBe("resuma o capítulo 2 de "); expect(semMencao("@entr")).toBe(""); expect(semMencao("sem menção")).toBe("sem menção");
  });
});
