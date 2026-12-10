import { describe, expect, it } from "vitest";
import { enderecoSemConvite } from "./linkDoBoard";

describe("#947: o código do convite sai do endereço", () => {
  it("tira só o convite; o board e a aba ficam", () => {
    expect(enderecoSemConvite("https://zaeon.com.br/research-lab?tab=sala-de-estudos&board=abc&convite=tok%2B1"))
      .toBe("/research-lab?tab=sala-de-estudos&board=abc");
  });
  it("mantém o #", () => {
    expect(enderecoSemConvite("https://zaeon.com.br/research-lab?board=abc&convite=t#x")).toBe("/research-lab?board=abc#x");
  });
  it("sem convite: nada a fazer", () => {
    expect(enderecoSemConvite("https://zaeon.com.br/research-lab?board=abc")).toBeNull();
    expect(enderecoSemConvite("não é endereço")).toBeNull();
  });
});
