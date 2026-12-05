import { describe, expect, it } from "vitest";
import { caixaDeVoz, lerCanalAoVivo, lerSinal, podeAssinar, presencaDaSala } from "./aoVivo";

const S = "5".repeat(24), U = "a".repeat(24), V = "b".repeat(24), C = "c".repeat(24);
const ctx = { salaId: S, canalId: C, userId: U, participa: true };

describe("canais ao vivo da sala", () => {
  it("lê os três tipos e recusa o resto", () => {
    expect(lerCanalAoVivo(presencaDaSala(S))).toEqual({ tipo: "presenca", salaId: S });
    expect(lerCanalAoVivo(caixaDeVoz(S, U))).toEqual({ tipo: "caixa", salaId: S, userId: U });
    expect(lerCanalAoVivo(`private-canal-${C}`)).toEqual({ tipo: "turma", canalId: C });
    expect(lerCanalAoVivo("presence-estudos-x")).toBeNull();
  });
  it("caixa de voz: só a própria; turma: só o canal desta sala; quem não participa: nada", () => {
    expect(podeAssinar({ tipo: "caixa", salaId: S, userId: U }, ctx)).toBe(true);
    expect(podeAssinar({ tipo: "caixa", salaId: S, userId: V }, ctx)).toBe(false);
    expect(podeAssinar({ tipo: "turma", canalId: "d".repeat(24) }, ctx)).toBe(false);
    expect(podeAssinar({ tipo: "presenca", salaId: S }, { ...ctx, participa: false })).toBe(false);
    expect(podeAssinar({ tipo: "presenca", salaId: "6".repeat(24) }, ctx)).toBe(false);
  });
});

describe("lerSinal", () => {
  it("aceita offer/answer/ICE em lote pra um userId", () => {
    expect(lerSinal({ to: V, data: [{ d: { type: "offer", sdp: "x" } }, { c: { candidate: "y" } }] })).toEqual({ to: V, data: [{ d: { type: "offer", sdp: "x" } }, { c: { candidate: "y" } }] });
  });
  it("recusa destino inválido, lote vazio, item estranho e o que não cabe no Pusher", () => {
    expect(lerSinal({ to: "x", data: [{ c: {} }] })).toBeNull();
    expect(lerSinal({ to: V, data: [] })).toBeNull();
    expect(lerSinal({ to: V, data: [{ script: 1 }] })).toBeNull();
    expect(lerSinal({ to: V, data: [{ d: { sdp: "z".repeat(10_000) } }] })).toBeNull();
  });
});
