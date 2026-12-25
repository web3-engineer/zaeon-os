import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ENDERECO_TRAVESSIA, TIPO_TRAVESSIA, abreTravessia, lerEventoTravessia, urlDaTravessia } from "./travessia";

const msg = (dados: unknown) => ({ type: TIPO_TRAVESSIA, dados });

describe("travessia — quando ela abre", () => {
  it("só saindo da NAVE de moto; de mochila, de outro lugar ou depois de falhar, o caminho antigo", () => {
    expect(abreTravessia({ nivel: "espaco", deMoto: true, falhou: false })).toBe(true);
    expect(abreTravessia({ nivel: "espaco", deMoto: false, falhou: false })).toBe(false);
    expect(abreTravessia({ nivel: "espaco", deMoto: true, falhou: true })).toBe(false);
    for (const nivel of ["zaeon", "lounge", "jardim", "minha-nave", null, undefined]) expect(abreTravessia({ nivel, deMoto: true, falhou: false })).toBe(false);
  });
});

describe("travessia — o endereço", () => {
  it("começa em voo, com a cor da moto e a do traje; cor estranha não entra no endereço", () => {
    expect(urlDaTravessia({ moto: "#A98bff", traje: "#45f0ff" })).toBe(`${ENDERECO_TRAVESSIA}?direto=1&cor=a98bff&traje=45f0ff`);
    expect(urlDaTravessia({ moto: "#a98bff" })).toBe(`${ENDERECO_TRAVESSIA}?direto=1&cor=a98bff`);
    for (const c of [undefined, null, "", "red", "#fff", "ff7ad9&auto=1"]) expect(urlDaTravessia({ moto: c, traje: c })).toBe(`${ENDERECO_TRAVESSIA}?direto=1`);
  });
  it("todo arquivo que a página do jogo pede existe na pasta (e o git não o ignora: `build/` está no .gitignore)", () => {
    const html = readFileSync("public/travessia/index.html", "utf8"), arquivos = html.match(/jogo\/[^"]+/g) ?? [];
    expect(arquivos).toHaveLength(4); expect(html).not.toMatch(/build\//i);
    for (const a of arquivos) expect(existsSync(`public/travessia/${a}`), a).toBe(true);
  });
});

describe("travessia — as mensagens do jogo", () => {
  it("lê os eventos simples, a saída e o fim da corrida", () => {
    expect(lerEventoTravessia(msg({ evento: "pronto" }))).toEqual({ evento: "pronto" });
    expect(lerEventoTravessia(msg({ evento: "sair", seguir: true }))).toEqual({ evento: "sair", seguir: true });
    expect(lerEventoTravessia(msg({ evento: "sair" }))).toEqual({ evento: "sair", seguir: false });
    expect(lerEventoTravessia(msg({ evento: "fim", venceu: true, pontos: 10, recorde: 20, ms: 900.7, setor: 3 }))).toEqual({ evento: "fim", venceu: true, pontos: 10, recorde: 20, ms: 900, setor: 3 });
  });
  it("ignora o que não é dele ou veio quebrado", () => {
    for (const x of [null, "sair", { type: "outro", dados: { evento: "sair" } }, msg(null), msg({ evento: "explodir" }), msg({ evento: "fim", pontos: "10" }), msg({ evento: "fim", venceu: true, pontos: NaN, recorde: 1, ms: 1, setor: 1 })]) expect(lerEventoTravessia(x)).toBeNull();
  });
});
