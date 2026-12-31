// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * No iPhone, focar um campo com letra menor que 16 px dá zoom na página inteira. A regra que impede isso mora em
 * app/globals.css e vale para todas as telas: se ela sumir numa limpeza de CSS, ninguém percebe no computador.
 */
const css = readFileSync(join(process.cwd(), "app/globals.css"), "utf8");
const bloco = /@media \(pointer: coarse\) \{\n([\s\S]*?)\n\}/.exec(css)?.[1] ?? "";

describe("campo de texto no toque", () => {
  it("o campo que herda a letra fica com 16 px no mínimo, sem encolher o que é maior", () => {
    expect(bloco).toContain("input, textarea, select { font-size: max(16px, 1em); }");
  });

  it("o campo com classe de letra pequena sobe para 16 px", () => {
    const regra = bloco.split("\n").find((l) => l.includes(":is(input, textarea, select):is(")) ?? "";
    for (const c of [".text-xs", ".text-sm", 'text-[12"', 'text-[13"', 'text-[14"', 'text-[15"']) expect(regra).toContain(c);
    expect(regra).toMatch(/\{ font-size: 16px; \}$/);
    // letra grande não entra na lista: o campo do código de entrada continua grande
    for (const c of ["text-base", "text-lg", "text-xl", 'text-[16"', 'text-[2']) expect(regra).not.toContain(c);
  });

  it("não mexe em editor de documento", () => {
    expect(bloco).not.toContain("contenteditable");
  });
});
