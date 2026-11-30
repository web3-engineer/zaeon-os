import { describe, it, expect } from "vitest";
import { respostaNoDmAgente, ehDmAgente } from "./dmAgente";

describe("conversa 1:1 com agente (Mensagens)", () => {
  it("só o agente da conversa responde, ninguém sai, ninguém entra", () => {
    expect(respostaNoDmAgente("examiner", ["aura", "examiner"])).toEqual({ respondem: ["examiner"], dispensadas: [], chamados: [], voltando: [] });
  });
  it("agente que não está mais disponível (removido da loja) → ninguém responde", () => {
    expect(respostaNoDmAgente("nina", ["aura"]).respondem).toEqual([]);
  });
  it("ehDmAgente", () => {
    expect(ehDmAgente({ dmAgente: "aura" })).toBe(true);
    expect(ehDmAgente({ dmAgente: null })).toBe(false);
    expect(ehDmAgente({})).toBe(false);
  });
});
