import { describe, expect, it } from "vitest";
import { cortar, estadoAgregado, folhas, ID_RAIZ, mapaDaArvore, montarArvore, profundidade } from "./mapa";
import type { MapaEstudo } from "./tipos";
import type { NoEstudo } from "@/lib/estudo/tipos";

const no = (id: string, pai: string | null, peso = 1) => ({ id, pai, nome: id, tipo: "x", estado: "falta" as const, peso });

describe("montarArvore", () => {
  it("raiz, filhos na ordem, peso das folhas (peso 0 conta 1) e órfão sob a raiz", () => {
    const m: MapaEstudo = { titulo: "t", relacoes: [], nos: [no("r", null), no("a", "r"), no("b", "r", 0), no("a1", "a"), no("o", "sumiu")] };
    const r = montarArvore(m)!;
    expect(r.id).toBe("r");
    expect(r.filhos.map((f) => f.id)).toEqual(["a", "b", "o"]);
    expect(r.filhos[0].filhos.map((f) => f.id)).toEqual(["a1"]);
    expect(r.pesoTotal).toBe(3);
    expect(folhas(r).map((f) => f.id)).toEqual(["a1", "b", "o"]);
    expect(profundidade(r)).toBe(2);
  });
  it("sem nós → null", () => {
    expect(montarArvore({ titulo: "t", nos: [], relacoes: [] })).toBeNull();
  });
});

describe("estadoAgregado", () => {
  it.each([
    [[], "falta"], [["feito", "agora"], "agora"], [["feito", "feito"], "feito"], [["feito", "falhou"], "falhou"],
    [["feito", "falta"], "agora"], [["falta", "falta"], "falta"],
  ] as const)("%j → %s", (es, esperado) => {
    expect(estadoAgregado([...es])).toBe(esperado);
  });
});

const lic = (id: string): NoEstudo => ({ id, tipo: "licao", titulo: `Lição ${id}`, filhos: [] });

describe("mapaDaArvore", () => {
  const arvore: NoEstudo[] = [
    { id: "m1", tipo: "modulo", titulo: "Fundamento", filhos: [lic("l11"), lic("l12")] },
    { id: "m2", tipo: "modulo", titulo: "Produto", filhos: [lic("l21"), { id: "p", tipo: "pasta", titulo: "extras", filhos: [lic("l22")] }] },
  ];
  it("estados pelo progresso, fases agregadas, autor da lição", () => {
    const m = mapaDaArvore({ titulo: "Meu estudo", arvore }, ["l11"], { l11: "u1" });
    const por = Object.fromEntries(m.nos.map((n) => [n.id, n]));
    expect(por[ID_RAIZ].nome).toBe("Meu estudo");
    expect(por[ID_RAIZ].pai).toBeNull();
    expect([por.l11.estado, por.l12.estado, por.l21.estado, por.l22.estado]).toEqual(["feito", "agora", "falta", "falta"]);
    expect(por.m1.estado).toBe("agora");
    expect(por.m2.estado).toBe("falta");
    expect(por.m1.tipo).toBe("fase");
    expect(por.p.tipo).toBe("pasta");
    expect(por.l22.pai).toBe("p");
    expect(por.l11.autorId).toBe("u1");
  });
  it("nó da árvore com id \"raiz\" não some (a raiz sintética tem outro id)", () => {
    const m = mapaDaArvore({ titulo: "T", arvore: [{ id: "raiz", tipo: "modulo", titulo: "Fase", filhos: [lic("l1")] }] }, [], {});
    const a = montarArvore(m)!;
    expect(a.id).toBe(ID_RAIZ);
    expect(a.filhos.map((f) => f.id)).toEqual(["raiz"]);
  });
  it("id \"constructor\" não herda autor do Object.prototype", () => {
    const m = mapaDaArvore({ titulo: "T", arvore: [{ id: "constructor", tipo: "modulo", titulo: "Fase", filhos: [lic("toString")] }] }, [], {});
    expect(m.nos.every((n) => n.autorId === undefined)).toBe(true);
  });
  it("lição feita com pastas continua feita (as pastas herdam)", () => {
    const comPasta: NoEstudo[] = [{ id: "m", tipo: "modulo", titulo: "F", filhos: [
      { id: "l1", tipo: "licao", titulo: "L1", filhos: [{ id: "p1", tipo: "pasta", titulo: "anexos", filhos: [] }] }, lic("l2")] }];
    const por = Object.fromEntries(mapaDaArvore({ titulo: "T", arvore: comPasta }, ["l1"], {}).nos.map((n) => [n.id, n]));
    expect(por.l1.estado).toBe("feito");
    expect(por.p1.estado).toBe("feito");
    expect(por.l2.estado).toBe("agora");
  });
  it("árvore vazia → só a raiz", () => {
    const m = mapaDaArvore({ titulo: "Vazio", arvore: [] }, [], {});
    expect(m.nos).toHaveLength(1);
    expect(montarArvore(m)!.filhos).toHaveLength(0);
  });
});

describe("cortar", () => {
  it("corta com reticências", () => {
    expect(cortar("abcdef", 4)).toBe("abc…");
    expect(cortar("abc", 4)).toBe("abc");
  });
});
