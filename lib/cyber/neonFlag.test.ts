// #905: o arquivo das flags não pode importar o three (senão a home volta a baixar o three inteiro)
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { tronOn as tronDoNeon } from "./neon";
import { tronOn } from "./neonFlag";

describe("neonFlag (#905)", () => {
  it("não importa nada: nem three, nem outro arquivo", () => {
    const src = readFileSync("lib/cyber/neonFlag.ts", "utf8");
    expect(src).not.toMatch(/^import /m);
  });
  it("o motoFisica pega o tronOn do arquivo leve, não do neon", () => {
    const src = readFileSync("lib/cyber/motoFisica.ts", "utf8");
    expect(src).toContain('from "./neonFlag"');
    expect(src).not.toContain('from "./neon"');
  });
  it("o neon reexporta a mesma função", () => {
    expect(tronDoNeon).toBe(tronOn);
  });
});
