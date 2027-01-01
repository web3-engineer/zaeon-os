import { describe, expect, it } from "vitest";
import { chaveDaConsulta, chaveDoLink, criarDeposito, haQuanto } from "./cacheDeRede";

describe("depósito do que veio da rede", () => {
  it("devolve o guardado com a idade, e esquece quando a validade passa", () => {
    let t = 1_000; const d = criarDeposito<string>({ validadeMs: 1_000, maxEntradas: 10, maxLetras: 100, agora: () => t });
    expect(d.pegar("a")).toBeNull(); expect(d.por("a", "x", 1)).toBe(true);
    t += 400; expect(d.pegar("a")).toEqual({ valor: "x", haMs: 400 });
    t += 600; expect(d.pegar("a")).toBeNull(); expect(d.entradas).toBe(0); expect(d.letras).toBe(0);
  });
  it("relógio que andou para trás não serve coisa velha como nova", () => {
    let t = 5_000; const d = criarDeposito<string>({ validadeMs: 1_000, maxEntradas: 10, maxLetras: 100, agora: () => t });
    d.por("a", "x", 1); t = 100; expect(d.pegar("a")).toBeNull();
  });
  it("teto de entradas e de letras: sai a mais antiga; o que não cabe inteiro não entra", () => {
    let t = 0; const d = criarDeposito<string>({ validadeMs: 10_000, maxEntradas: 2, maxLetras: 10, agora: () => t });
    d.por("a", "1", 4); t++; d.por("b", "2", 4); t++; d.por("c", "3", 4);
    expect(d.pegar("a")).toBeNull(); expect(d.pegar("b")?.valor).toBe("2"); expect(d.pegar("c")?.valor).toBe("3"); expect(d.letras).toBe(8);
    expect(d.por("d", "4", 9)).toBe(true); expect(d.entradas).toBe(1); expect(d.letras).toBe(9);
    expect(d.por("e", "5", 11)).toBe(false); expect(d.pegar("e")).toBeNull(); expect(d.pegar("d")?.valor).toBe("4");
    d.por("d", "4b", 2); expect(d.letras).toBe(2); expect(d.entradas).toBe(1);
    for (const ruim of [NaN, -5, Infinity]) d.por("z", "z", ruim); expect(d.letras).toBeLessThanOrEqual(10);
    d.limpar(); expect(d.entradas).toBe(0);
  });
  it("chaves: a consulta ignora caixa e espaços; o link é por pessoa, sem o trecho depois de #, e sem pessoa não há chave", () => {
    expect(chaveDaConsulta("  Fotossíntese   C4 ")).toBe("fotossíntese c4");
    expect(chaveDoLink("u1", "https://a.org/p?x=1#topo")).toBe(chaveDoLink("u1", "https://a.org/p?x=1"));
    expect(chaveDoLink("u1", "https://a.org/p")).not.toBe(chaveDoLink("u2", "https://a.org/p"));
    expect(chaveDoLink("u1", "https://a.org/p?x=1")).not.toBe(chaveDoLink("u1", "https://a.org/p?x=2"));
    for (const u of [undefined, null, "", "  "]) expect(chaveDoLink(u, "https://a.org/p")).toBeNull();
    expect(chaveDoLink("u1", "isto não é link")).toBeNull();
    expect(haQuanto(20_000)).toBe("há menos de 1 minuto"); expect(haQuanto(185_000)).toBe("há 3 min");
  });
});
