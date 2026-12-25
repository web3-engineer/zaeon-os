import { describe, expect, it } from "vitest";
import { tempoLegivel, textoDoConvite } from "./travessiaConvite";

describe("convite da travessia", () => {
  it("tempo em minutos e segundos", () => {
    expect(tempoLegivel(128_400)).toBe("2:08");
    expect(tempoLegivel(59_999)).toBe("0:59");
    expect(tempoLegivel(-5)).toBe("0:00");
  });
  it("quem chegou desafia com o tempo; quem ainda não jogou só convida", () => {
    expect(textoDoConvite(339_000)).toContain("5:39");
    expect(textoDoConvite()).toContain("buraco negro");
    expect(textoDoConvite(0)).toBe(textoDoConvite(null));
  });
});
