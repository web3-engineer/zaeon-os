import { describe, expect, it } from "vitest";
import { CONSTANTES, acharConstantes, constanteEmFrase, valorEmTexto } from "./constantes";
import { rodarConstante } from "./toolsRigor";

const id = (q: string) => acharConstantes(q).map((c) => c.id);
describe("constantes físicas", () => {
  it("a tabela é coerente: sem identificador repetido e com as relações exatas batendo", () => {
    expect(new Set(CONSTANTES.map((c) => c.id)).size).toBe(CONSTANTES.length);
    const v = Object.fromEntries(CONSTANTES.map((c) => [c.id, c.valor]));
    const perto = (a: number, b: number, tol = 1e-9) => expect(Math.abs(a / b - 1)).toBeLessThan(tol);
    perto(v.r, v.k * v.na); perto(v.f, v.e * v.na); perto(v.hbar, v.h / (2 * Math.PI)); perto(v.ev, v.e);
    perto(v.al, v.c * 365.25 * 86400); perto(v.pc, v.ua * 648000 / Math.PI);
    perto(v.mu0 * v.eps0 * v.c ** 2, 1, 1e-8); // as duas medidas têm de fechar com c
    perto(v.alpha, v.e ** 2 / (4 * Math.PI * v.eps0 * v.hbar * v.c), 1e-8);
    perto(v.a0, v.hbar / (v.me * v.c * v.alpha), 1e-8); perto(v.sigma, 2 * Math.PI ** 5 * v.k ** 4 / (15 * v.h ** 3 * v.c ** 2), 1e-8);
  });

  it("acha por símbolo (com caixa), por nome em português e em inglês, sem acento", () => {
    expect(id("G")).toEqual(["g_grav"]); expect(id("c")).toEqual(["c"]); expect(id("R")).toEqual(["r"]);
    expect(id("constante de Planck")[0]).toBe("h"); expect(id("planck reduzida")[0]).toBe("hbar"); expect(id("avogadro")).toEqual(["na"]);
    expect(id("massa do eletron")).toEqual(["me"]); expect(id("speed of light")).toEqual(["c"]); expect(id("gravidade")[0]).toBe("g0");
    expect(id("ano-luz")).toEqual(["al"]); expect(id("")).toEqual([]); expect(id("constante de nada que existe")).toEqual([]);
  });

  it("escreve o valor do jeito que se lê e diz se é exato", () => {
    expect(valorEmTexto(6.62607015e-34)).toBe("6,62607015 × 10⁻³⁴"); expect(valorEmTexto(299792458)).toBe("2,99792458 × 10⁸"); expect(valorEmTexto(9.80665)).toBe("9,80665");
    expect(constanteEmFrase(CONSTANTES.find((c) => c.id === "c")!)).toBe("Velocidade da luz no vácuo (c) = 2,99792458 × 10⁸ m/s. Valor exato. Origem: SI (definição).");
    expect(constanteEmFrase(CONSTANTES.find((c) => c.id === "g_grav")!)).toContain("medido");
  });

  it("a ferramenta responde a constante pedida e lista as que existem quando não acha", () => {
    const r = rodarConstante({ nome: "boltzmann" }); expect(r.ok && String(r.findings?.[0]?.claim)).toContain("1,380649 × 10⁻²³ J/K");
    const nada = rodarConstante({ nome: "constante do zé" }); expect(nada.ok).toBe(false); expect(nada.ok ? "" : nada.error).toContain("velocidade da luz");
    expect(rodarConstante({}).ok).toBe(false);
  });
});
