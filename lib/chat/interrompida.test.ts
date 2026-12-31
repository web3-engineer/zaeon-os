import { describe, expect, it } from "vitest";
import { MARCA_INTERROMPIDA, textoInterrompido } from "./interrompida";

describe("resposta interrompida", () => {
  it("nada chegou: só o aviso, sem guardar", () => {
    expect(textoInterrompido("")).toEqual({ texto: "Resposta interrompida.", guardar: false });
    expect(textoInterrompido("  \n ")).toEqual({ texto: "Resposta interrompida.", guardar: false });
  });
  it("pedaço curto aparece com a marca mas não é guardado; pedaço que vale é guardado", () => {
    expect(textoInterrompido("A deriv")).toEqual({ texto: `A deriv\n\n${MARCA_INTERROMPIDA}`, guardar: false });
    const longo = "A derivada mede a taxa de variação de uma função em um ponto.  \n";
    expect(textoInterrompido(longo)).toEqual({ texto: `${longo.trimEnd()}\n\n${MARCA_INTERROMPIDA}`, guardar: true });
  });
  it("bloco de código aberto é fechado antes da marca; bloco já fechado fica como está", () => {
    const aberto = "Veja o código de exemplo abaixo:\n```python\ndef f(x):\n    return x";
    expect(textoInterrompido(aberto).texto).toBe(`${aberto}\n\`\`\`\n\n${MARCA_INTERROMPIDA}`);
    const fechado = "Veja o código de exemplo abaixo:\n```python\nprint(1)\n```";
    expect(textoInterrompido(fechado).texto).toBe(`${fechado}\n\n${MARCA_INTERROMPIDA}`);
  });
});
