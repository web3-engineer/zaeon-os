import { describe, expect, it } from "vitest";
import { canalDoEstudo, estudoDoCanal, montarGente } from "./gente";

const ID = "a".repeat(24);

describe("canal de presença do estudo", () => {
  it("ida e volta", () => {
    expect(canalDoEstudo(ID)).toBe(`presence-estudo-${ID}`);
    expect(estudoDoCanal(`presence-estudo-${ID}`)).toBe(ID);
  });
  it("outro nome não é do estudo", () => {
    expect(estudoDoCanal(`presence-estudos-${ID}`)).toBeNull();
    expect(estudoDoCanal("presence-estudo-123")).toBeNull();
    expect(estudoDoCanal(`private-estudo-${ID}`)).toBeNull();
    expect(estudoDoCanal("")).toBeNull();
  });
});

describe("montarGente", () => {
  const usuarios = [{ id: "d", name: "Don", image: "d.png" }, { id: "g", name: "Giulia", image: null }, { id: "b", name: "Bia", image: "b.png" }];
  it("dono primeiro, membros pelo nome, com foto e papel", () => {
    expect(montarGente("d", [{ userId: "g", papel: "editor" }, { userId: "b", papel: "leitor" }], usuarios)).toEqual([
      { userId: "d", nome: "Don", imagem: "d.png", papel: "dono" },
      { userId: "b", nome: "Bia", imagem: "b.png", papel: "leitor" },
      { userId: "g", nome: "Giulia", imagem: null, papel: "editor" },
    ]);
  });
  it("sem nome vira Alguém; papel estranho e repetidos ficam de fora", () => {
    expect(montarGente("d", [{ userId: "x", papel: "editor" }, { userId: "g", papel: "dono" }, { userId: "d", papel: "leitor" }], usuarios)).toEqual([
      { userId: "d", nome: "Don", imagem: "d.png", papel: "dono" },
      { userId: "x", nome: "Alguém", imagem: null, papel: "editor" },
    ]);
  });
});
