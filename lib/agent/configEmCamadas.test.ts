import { describe, expect, it } from "vitest";
import { resolucaoEmTexto, resolverCamadas } from "./configEmCamadas";

const T = ["# política da casa", "[global]", "modelo = local", "!limite = 100", "idioma = pt", "[equipe]", "modelo = claude", "limite = 500", "! registro = ligado", "[pessoa]", "modelo = rapido", "limite=9999", "registro = desligado", "tema = escuro"].join("\n");
describe("configuração em camadas com travas", () => {
  it("a camada de baixo sobrepõe, a trava segura, e cada ajuste diz de onde veio", () => {
    const r = resolverCamadas(T); expect(r.camadas).toEqual(["global", "equipe", "pessoa"]); expect(r.erros).toEqual([]);
    expect(r.ajustes).toEqual([
      { chave: "idioma", valor: "pt", origem: "global", travadoPor: null, sobrepos: [], barradas: [] },
      { chave: "limite", valor: "100", origem: "global", travadoPor: "global", sobrepos: [], barradas: [{ camada: "equipe", valor: "500" }, { camada: "pessoa", valor: "9999" }] },
      { chave: "modelo", valor: "rapido", origem: "pessoa", travadoPor: null, sobrepos: [{ camada: "global", valor: "local" }, { camada: "equipe", valor: "claude" }], barradas: [] },
      { chave: "registro", valor: "ligado", origem: "equipe", travadoPor: "equipe", sobrepos: [], barradas: [{ camada: "pessoa", valor: "desligado" }] },
      { chave: "tema", valor: "escuro", origem: "pessoa", travadoPor: null, sobrepos: [], barradas: [] },
    ]);
  });
  it("o texto resume e mostra o que foi barrado", () => {
    const t = resolucaoEmTexto(resolverCamadas(T)); expect(t.split("\n")[0]).toBe("5 ajustes em 3 camadas (global > equipe > pessoa). 3 tentativas barradas por trava.");
    expect(t).toContain("limite = 100   (de global, travado por global; barrou equipe: 500, pessoa: 9999)"); expect(t).toContain("modelo = rapido   (de pessoa)"); expect(resolucaoEmTexto(resolverCamadas(""))).toBe("Nenhum ajuste lido.\n");
  });
  it("uma camada pode travar o que ela mesma sobrepôs; a mesma camada pode corrigir o próprio valor travado", () => {
    const r = resolverCamadas("[a]\nx = 1\n[b]\n!x = 2\n!x = 3\n[c]\nx = 4"); expect(r.ajustes[0]).toMatchObject({ valor: "3", origem: "b", travadoPor: "b", barradas: [{ camada: "c", valor: "4" }] });
  });
  it("aponta linha solta, ajuste fora de camada, camada repetida e sem nome", () => {
    const r = resolverCamadas("solto = 1\n[a]\nisto não é ajuste\nk = v\n[ ]\nz = 1\n[a]\nk = w");
    expect(r.erros).toEqual(["Linha 1: o ajuste está fora de uma camada. Comece com [nome da camada].", "Linha 3: não entendi. Escreva ajuste = valor.", "Linha 5: camada sem nome.", "Linha 6: o ajuste está fora de uma camada. Comece com [nome da camada].", "Linha 7: a camada a aparece duas vezes; juntei as duas na posição da primeira."]);
    expect(r.ajustes).toEqual([{ chave: "k", valor: "w", origem: "a", travadoPor: null, sobrepos: [{ camada: "a", valor: "v" }], barradas: [] }]); expect(resolucaoEmTexto(r)).toContain("Problemas:\n- Linha 1:");
  });
});
