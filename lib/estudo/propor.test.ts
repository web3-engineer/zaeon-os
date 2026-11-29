import { describe, it, expect } from "vitest";
import { proporArvore } from "./propor";
import { validarArvore } from "./arvore";

describe("proporArvore", () => {
  it("gen que lança → árvore padrão válida (3 módulos × 2 lições)", async () => {
    const a = await proporArvore("anatomia", async () => { throw new Error("x"); });
    expect(a.map((m) => m.titulo)).toEqual(["Fundamentos", "Aprofundando", "Aplicações"]);
    expect(a.every((m) => m.tipo === "modulo" && m.filhos.length === 2 && m.filhos.every((l) => l.tipo === "licao"))).toBe(true);
    expect(validarArvore(a)).toEqual(a);
  });
  it("8 módulos → corta em 6; lições em 5", async () => {
    const modulos = Array.from({ length: 8 }, (_, i) => ({ titulo: `M${i}`, licoes: Array.from({ length: 8 }, (_, j) => `L${j}`) }));
    const a = await proporArvore("x", (async () => ({ modulos })) as any);
    expect(a).toHaveLength(6);
    expect(a[0].filhos).toHaveLength(5);
    expect(a[0].titulo).toBe("M0");
  });
  it("lixo (poucos módulos / sem lições) → padrão", async () => {
    const a = await proporArvore("x", (async () => ({ modulos: [{ titulo: "só um", licoes: [] }] })) as any);
    expect(a).toHaveLength(3);
    expect(a[0].titulo).toBe("Fundamentos");
  });
});
