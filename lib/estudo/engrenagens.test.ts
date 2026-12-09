import { describe, expect, it } from "vitest";
import type { NoEstudo } from "./tipos";
import { caminhoEngrenagem, estadoDoModulo, energiaSegue, primeiraLicao, trilhoMini } from "./engrenagens";

const no = (id: string, tipo: NoEstudo["tipo"], filhos: NoEstudo[] = [], titulo = id): NoEstudo => ({ id, tipo, titulo, filhos });
const arvore: NoEstudo[] = [
  no("m1", "modulo", [no("l11", "licao", [no("p", "pasta")]), no("p12", "pasta"), no("l13", "licao")], "Memória"),
  no("m2", "modulo", [no("l21", "licao")], "Ferramentas"),
  no("m3", "modulo", [], "Vazio"),
];

describe("estadoDoModulo", () => {
  const de = (m: Record<string, "feita" | "agora" | "depois">) => (id: string) => m[id] ?? "depois";
  it("todas as lições feitas → feita", () => {
    expect(estadoDoModulo(arvore[0], de({ l11: "feita", l13: "feita" }))).toBe("feita");
  });
  it("contém a atual → agora", () => {
    expect(estadoDoModulo(arvore[0], de({ l11: "feita", l13: "agora" }))).toBe("agora");
  });
  it("nenhuma feita nem atual (ou sem lições) → depois", () => {
    expect(estadoDoModulo(arvore[1], de({}))).toBe("depois");
    expect(estadoDoModulo(arvore[2], de({}))).toBe("depois");
  });
  it("parte feita, sem a atual → depois (a energia ainda não chegou)", () => {
    expect(estadoDoModulo(arvore[0], de({ l11: "feita" }))).toBe("depois");
  });
});

describe("trilhoMini", () => {
  it("só módulos e lições, em ordem, com a numeração da árvore (pastas contam na posição, como hoje)", () => {
    expect(trilhoMini(arvore)).toEqual([
      { id: "m1", numero: "1", titulo: "Memória", tipo: "modulo" },
      { id: "l11", numero: "1.1", titulo: "l11", tipo: "licao" },
      { id: "l13", numero: "1.3", titulo: "l13", tipo: "licao" },
      { id: "m2", numero: "2", titulo: "Ferramentas", tipo: "modulo" },
      { id: "l21", numero: "2.1", titulo: "l21", tipo: "licao" },
      { id: "m3", numero: "3", titulo: "Vazio", tipo: "modulo" },
    ]);
  });
});

describe("lição dentro de pasta", () => {
  const funda = [no("m", "modulo", [no("p", "pasta", [no("x", "licao")]), no("y", "licao")])];
  it("entra no trilho (numerada como na árvore aberta), conta no estado do módulo e pode ser a 1ª", () => {
    expect(trilhoMini(funda).map((n) => `${n.id}:${n.numero}`)).toEqual(["m:1", "x:1.1", "y:1.2"]);
    expect(estadoDoModulo(funda[0], (id) => (id === "x" ? "agora" : "depois"))).toBe("agora");
    expect(primeiraLicao(funda[0])).toBe("x");
  });
});

describe("energiaSegue", () => {
  it("o fio segue aceso enquanto algum irmão abaixo é feita ou agora", () => {
    expect(energiaSegue(["feita", "agora", "depois"], 0)).toBe("agora");
    expect(energiaSegue(["feita", "feita", "depois"], 0)).toBe("feita");
    expect(energiaSegue(["feita", "depois", "depois"], 0)).toBe("depois");
    expect(energiaSegue(["feita", "agora"], 1)).toBeNull();
  });
});

describe("caminhoEngrenagem", () => {
  it("um contorno fechado com 4 pontos por dente", () => {
    const d = caminhoEngrenagem(8, 7);
    expect(d.startsWith("M")).toBe(true);
    expect(d.endsWith("Z")).toBe(true);
    expect(d.match(/L/g)!.length).toBe(8 * 4 - 1);
  });
});
