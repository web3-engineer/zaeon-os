import { describe, expect, it } from "vitest";
import { CHAVE_AVISAR_PRONTO, MARCA_DE_PRONTA, CORPO_DO_AVISO, aoFicarPronta, avisoLigado, estadoEmFrase, gravarAvisoLigado, tituloComMarca, tituloSemMarca } from "./avisoDePronto";

const guarda = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } }; };

describe("aviso de resposta pronta", () => {
  it("a marca entra uma vez só no título e sai inteira", () => {
    expect(tituloComMarca("Zaeon | Chat")).toBe(`${MARCA_DE_PRONTA}Zaeon | Chat`); expect(tituloComMarca(tituloComMarca("Zaeon | Chat"))).toBe(`${MARCA_DE_PRONTA}Zaeon | Chat`);
    expect(tituloSemMarca(`${MARCA_DE_PRONTA}${MARCA_DE_PRONTA}Zaeon`)).toBe("Zaeon"); expect(tituloSemMarca("Zaeon")).toBe("Zaeon");
  });
  it("com a aba à vista não faz nada; escondida, marca sempre e avisa só com o sim da pessoa e do navegador", () => {
    expect(aoFicarPronta({ escondida: false, ligado: true, permissao: "granted" })).toEqual({ marca: false, aviso: false });
    expect(aoFicarPronta({ escondida: true, ligado: false, permissao: "granted" })).toEqual({ marca: true, aviso: false });
    expect(aoFicarPronta({ escondida: true, ligado: true, permissao: "default" })).toEqual({ marca: true, aviso: false });
    expect(aoFicarPronta({ escondida: true, ligado: true, permissao: "denied" })).toEqual({ marca: true, aviso: false });
    expect(aoFicarPronta({ escondida: true, ligado: true, permissao: "granted" })).toEqual({ marca: true, aviso: true });
  });
  it("começa desligado, liga e desliga sem deixar a chave para trás", () => {
    const g = guarda(); expect(avisoLigado(g)).toBe(false);
    gravarAvisoLigado(g, true); expect(avisoLigado(g)).toBe(true); gravarAvisoLigado(g, false); expect(g.getItem(CHAVE_AVISAR_PRONTO)).toBeNull();
  });
  it("explica por que o aviso não vai sair, e o aviso do sistema não leva texto da conversa", () => {
    expect(estadoEmFrase(true, "denied")).toMatch(/bloqueando/); expect(estadoEmFrase(false, "sem-suporte")).toMatch(/não mostra avisos/); expect(estadoEmFrase(true, "granted")).toMatch(/^Ligado/);
    expect(estadoEmFrase(false, "default")).toBe(""); expect(estadoEmFrase(false, "granted")).toBe(""); expect(CORPO_DO_AVISO).toBe("A resposta que você pediu ficou pronta.");
  });
});
