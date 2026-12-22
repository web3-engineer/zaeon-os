// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { DESENHO_MS, DESENHO_PARADO_MS, IDIOMAS, SAIDA_MS, SCRIPT_IDIOMA, TETO_MS, faltaParaSair } from "./abertura";

describe("faltaParaSair", () => {
  const base = { menosMovimento: false };
  it("espera o site ficar pronto", () => expect(faltaParaSair({ ...base, decorrido: 3000, pronto: false })).toBeNull());
  it("site pronto cedo: termina o desenho antes de sair", () => expect(faltaParaSair({ ...base, decorrido: 400, pronto: true })).toBe(DESENHO_MS - 400));
  it("site pronto depois do desenho: sai na hora", () => expect(faltaParaSair({ ...base, decorrido: 2500, pronto: true })).toBe(0));
  it("nunca prende: no teto sai mesmo sem estar pronto", () => expect(faltaParaSair({ ...base, decorrido: TETO_MS, pronto: false })).toBe(0));
  it("menos movimento: espera bem menos", () => expect(faltaParaSair({ decorrido: 0, pronto: true, menosMovimento: true })).toBe(DESENHO_PARADO_MS));
});

describe("o CSS acompanha os tempos daqui", () => {
  const css = readFileSync("components/main/abertura.module.css", "utf8");
  it("sumiço", () => expect(css).toContain(`opacity ${SAIDA_MS}ms`));
  it("o último traço termina dentro do desenho", () => {
    const [, dur] = css.match(/desenhar (\d+)ms/)!;
    const atrasos = [...css.matchAll(/--atraso: (\d+)ms/g)].map((m) => Number(m[1]));
    expect(atrasos.length).toBeGreaterThanOrEqual(5);
    expect(Math.max(...atrasos) + Number(dur)).toBeLessThanOrEqual(DESENHO_MS);
  });
});

describe("SCRIPT_IDIOMA", () => {
  const pedidos = () => [...document.head.querySelectorAll<HTMLLinkElement>("link[rel=preload]")].map((l) => l.getAttribute("href"));
  const rodar = () => new Function(SCRIPT_IDIOMA)();
  afterEach(() => { document.head.innerHTML = ""; localStorage.clear(); });

  it("a lista é a das pastas de public/locales e a do i18n", () => {
    expect([...IDIOMAS]).toEqual(readdirSync("public/locales").filter((d) => !d.startsWith(".")).sort());
    expect(readFileSync("src/i18n.ts", "utf8")).toContain(`supportedLngs: ${JSON.stringify(IDIOMAS).replace(/,/g, ", ")}`);
  });
  it("português salvo → pt e a reserva en", () => {
    localStorage.setItem("i18nextLng", "pt-BR"); rodar();
    expect(pedidos()).toEqual(["/locales/pt/common.json", "/locales/en/common.json"]);
  });
  it("inglês → um download só", () => {
    localStorage.setItem("i18nextLng", "en-US"); rodar();
    expect(pedidos()).toEqual(["/locales/en/common.json"]);
  });
});
