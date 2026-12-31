import { describe, expect, it } from "vitest";
import { ENDERECO_NAVE, ROTA_CHEGADA, ROTA_NAVE_ATUAL, TIPO_NAVE, abreNaveUnity, lerEventoNave, urlDaNave } from "./naveUnity";

const busca = (rota: string) => rota.slice(rota.indexOf("?"));

describe("nave nova — quando ela abre", () => {
  it("é o começo do cyberespaço", () => { for (const s of ["", "?", "?depurar", "?sala="]) expect(abreNaveUnity(s), s).toBe(true); });
  it("convite, mundo, a chegada da Travessia e o botão da nave atual ficam na nave em three.js", () => {
    for (const s of ["?sala=abc", "?mundo=1", "?mundo=1&sala=abc", busca(ROTA_CHEGADA), busca(ROTA_NAVE_ATUAL)]) expect(abreNaveUnity(s), s).toBe(false);
  });
});

it("com a vida a bordo ligada, o convite abre nela; o mundo e a nave atual não", () => {
  expect(abreNaveUnity("?sala=abc", true)).toBe(true);
  for (const s of ["?mundo=1&sala=abc", "?nave=atual&sala=abc"]) expect(abreNaveUnity(s, true), s).toBe(false);
});

describe("nave nova — as mensagens e o endereço", () => {
  it("lê só os eventos dela", () => {
    for (const evento of ["pronto", "erro", "portal", "estudos"]) expect(lerEventoNave({ type: TIPO_NAVE, dados: { evento } })).toBe(evento);
    for (const x of [null, "portal", { type: "zaeon:travessia", dados: { evento: "pronto" } }, { type: TIPO_NAVE }, { type: TIPO_NAVE, dados: null }, { type: TIPO_NAVE, dados: { evento: "sair" } }, { type: TIPO_NAVE, dados: { evento: 1 } }]) expect(lerEventoNave(x)).toBeNull();
  });
  it("liga as mensagens e leva a cor da moto e a do traje; cor estranha não entra no endereço", () => {
    expect(urlDaNave({ moto: "#A98bff", traje: "#45F0ff" })).toBe(`${ENDERECO_NAVE}?site=1&cor=a98bff&traje=45f0ff`);
    for (const c of [undefined, null, "", "red", "ff7ad9&x=1"]) expect(urlDaNave({ moto: c, traje: c })).toBe(`${ENDERECO_NAVE}?site=1`);
  });
});
