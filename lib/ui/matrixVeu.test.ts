import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CICLO_MS, PRESSA, noCiclo } from "./cicloFundo";
import { CICLO_S, ENTRADAS, GLIFOS, abertura, cobertura, grade } from "./matrixVeu";

const css = readFileSync("components/sub/hero-aquario.module.css", "utf8");

describe("cobertura — o véu fecha na entrada de cada cena e abre depois", () => {
  it("cada entrada é o instante em que a cena começa a aparecer na folha de estilo", () => {
    for (const e of ENTRADAS) {
      const bloco = css.slice(css.lastIndexOf(`@keyframes ${e.quadros} {`)).split("\n}")[0];   // a última definição é a que vale
      expect(bloco, e.quadros).toContain("opacity: 0");
      const pct = (e.em * 100).toFixed(4).replace(/0+$/, "").replace(/\.$/, "");
      expect(bloco, `${e.quadros} deveria ter ${pct}%`).toContain(`${pct}%`);
    }
    expect(css).toContain(`revelar-mar ${CICLO_S}s`);
  });
  it("na entrada o véu está fechado; alguns segundos depois a cena original aparece sem nada por cima", () => {
    for (const e of ENTRADAS) {
      const t = e.em * CICLO_S;
      expect(cobertura(t + 0.5), e.cena).toBe(1); expect(cobertura(t + 2.6), e.cena).toBe(0);
    }
  });
  it("fecha um pouco ANTES da entrada: a troca de cena acontece atrás dos caracteres", () => {
    const t = ENTRADAS[0].em * CICLO_S;
    expect(cobertura(t - 0.2)).toBeGreaterThan(0.2); expect(cobertura(t - 2)).toBe(0);
  });
  it("nunca passa de 0..1, o ciclo se repete, e a cena original fica sem véu em boa parte dele", () => {
    let aberto = 0;
    for (let t = -5; t < CICLO_S * 2; t += 0.1) { const c = cobertura(t); expect(c).toBeGreaterThanOrEqual(0); expect(c).toBeLessThanOrEqual(1); if (t >= 0 && t < CICLO_S && c === 0) aberto++; }
    expect(aberto / (CICLO_S * 10)).toBeGreaterThan(0.42);
    expect(cobertura(20)).toBeCloseTo(cobertura(20 + CICLO_S * 3), 6);
  });
  it("as entradas estão em ordem e dentro do ciclo", () => {
    const em = ENTRADAS.map((e) => e.em);
    expect(em).toEqual([...em].sort((a, b) => a - b)); expect(Math.min(...em)).toBeGreaterThan(0); expect(Math.max(...em)).toBeLessThan(1);
  });
});

describe("o ciclo mais curto", () => {
  it("a conta do roteiro original acompanha o ciclo de hoje", () => {
    expect(noCiclo(83000)).toBeCloseTo(CICLO_MS, 6); expect(noCiclo(0)).toBe(0); expect(PRESSA).toBeGreaterThan(1);
    expect(CICLO_MS).toBe(CICLO_S * 1000);
  });
  it("toda animação do ciclo das cenas dura exatamente o ciclo (uma só fora do passo já dessincroniza o véu)", () => {
    const DO_CICLO = ["ampliar-atomos", "anatomia-frente", "anatomia-perfil", "anatomia-tres-quartos", "aparecer-semente", "aproximar-anatomia", "aproximar-cerebro", "atividade-mar", "contraste-cosmos", "crescer-arvore", "crescer-broto", "dissolver-corpo", "mergulhar-na-copa", "mostrar-dna", "mostrar-natureza", "nascer-dna", "retirar-vidro", "revelar-anatomia", "revelar-atomos", "revelar-coracao", "revelar-cosmos", "revelar-mar", "sair-portal", "sinapses-cerebro", "viagem-buraco-negro"];
    for (const nome of DO_CICLO) {
      const usos = [...css.matchAll(new RegExp(`(?<![\\w-])${nome} ([\\d.]+)(m?s)`, "g"))];
      expect(usos.length, nome).toBeGreaterThan(0);
      for (const u of usos) expect(`${nome} ${u[1]}${u[2]}`).toBe(`${nome} ${CICLO_S}s`);
    }
  });
});

describe("abertura — a página abre em caracteres", () => {
  it("fechado no começo, aberto poucos segundos depois, sem voltar a fechar", () => {
    expect(abertura(0)).toBe(1); expect(abertura(1.2)).toBe(1); expect(abertura(1.9)).toBeLessThan(1); expect(abertura(1.9)).toBeGreaterThan(0); expect(abertura(2.6)).toBe(0); expect(abertura(60)).toBe(0);
  });
});

describe("grade e glifos", () => {
  it("tela maior e modo leve usam célula maior (menos caracteres para pintar)", () => {
    expect(grade(3840, 2160).celH).toBeGreaterThan(grade(1440, 900).celH);
    expect(grade(1440, 900, true).celH).toBeGreaterThan(grade(1440, 900).celH);
    expect(grade(3840, 2160).cols * grade(3840, 2160).rows).toBeLessThan(45000);
    expect(grade(0, 0)).toMatchObject({ cols: 1, rows: 1 });
  });
  it("os glifos são caracteres simples (um por célula)", () => {
    expect(GLIFOS.length).toBeGreaterThan(40); expect([...GLIFOS].length).toBe(GLIFOS.length);
  });
});
