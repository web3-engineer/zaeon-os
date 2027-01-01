import { describe, expect, it } from "vitest";
import { MAX_SVG, laudoDoSvg, svgComoImagem } from "./svg";

const ok = (t: string) => { const r = laudoDoSvg(t); if (!r.ok) throw new Error(r.erro); return r; };
describe("laudo de um SVG", () => {
  it("desenho simples: medidas, contagem de elementos e nenhum aviso; cabeçalho XML, DOCTYPE e comentário não atrapalham", () => {
    const r = ok(`<?xml version="1.0"?>\n<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "x.dtd">\n<!-- <script>no comentário</script> -->\n<svg xmlns="http://www.w3.org/2000/svg" width="120" height='80' viewBox="0 0 120 80"><g><rect/><rect/><circle/></g><path d="M0 0"/></svg>`);
    expect(r).toMatchObject({ largura: "120", altura: "80", viewBox: "0 0 120 80", elementos: 6, avisos: [] });
    expect(r.tags).toEqual([{ tag: "rect", quantos: 2 }, { tag: "circle", quantos: 1 }, { tag: "g", quantos: 1 }, { tag: "path", quantos: 1 }]);
    expect(r.imagem.startsWith("data:image/svg+xml;charset=utf-8,%3C%3Fxml")).toBe(true);
    expect(ok("<svg><rect/></svg>")).toMatchObject({ largura: null, altura: null, viewBox: null });
  });
  it("o endereço de xmlns não conta como coisa de fora", () => {
    expect(ok(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><rect/></svg>`).avisos).toEqual([]);
  });
  it("avisa de script, de atributo que dispara código, de link javascript:, de página embutida, de endereço de fora e de foto embutida", () => {
    const r = ok(`<svg onload="x()"><script>alert(1)</script><a href="javascript:alert(1)"><rect onclick='y()'/></a><foreignObject><div/></foreignObject>
      <image href="https://rastro.exemplo.com/p.png"/><use xlink:href="//cdn.exemplo.org/a.svg#x"/><style>@import url("https://fontes.exemplo.net/f.css"); .a{fill:url(https://rastro.exemplo.com/g.svg#g)}</style><image href="data:image/png;base64,AAAA"/></svg>`);
    expect(r.avisos.length).toBe(6);
    expect(r.avisos[0]).toContain("1 bloco de script"); expect(r.avisos[1]).toContain("2 atributos que disparam"); expect(r.avisos[2]).toContain("javascript:");
    expect(r.avisos[3]).toContain("1 trecho de página embutido"); expect(r.avisos[4]).toContain("4 endereços de fora (rastro.exemplo.com, cdn.exemplo.org, fontes.exemplo.net)"); expect(r.avisos[5]).toContain("1 foto embutida");
  });
  it("recusa em palavras o que não é SVG, o vazio, o grande demais e o que declara entidades", () => {
    const e = (t: unknown) => { const r = laudoDoSvg(t); return r.ok ? "" : r.erro; };
    expect(e("")).toBe("Arquivo vazio."); expect(e(null)).toBe("Arquivo vazio."); expect(e("   \n")).toBe("Arquivo vazio.");
    expect(e("<html><body><svg/></body></html>")).toContain("não parece um SVG"); expect(e("texto solto <svg></svg>")).toContain("não parece um SVG"); expect(e("{\"a\":1}")).toContain("não parece um SVG");
    expect(e(`<svg>${"<g/>".repeat(MAX_SVG / 4)}</svg>`)).toContain("teto é 2 MB");
    expect(e(`<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY a "aaaaaaaaaa"><!ENTITY b "&a;&a;&a;">]><svg><text>&b;</text></svg>`)).toContain("entidades próprias");
  });
  it("o endereço de imagem leva o texto inteiro codificado: aspas, cerquilha e acento não quebram", () => {
    const t = `<svg><text fill="#f00">é "assim" & pronto</text></svg>`;
    expect(decodeURIComponent(svgComoImagem(t).slice("data:image/svg+xml;charset=utf-8,".length))).toBe(t);
    expect(svgComoImagem(t)).not.toContain("#"); expect(svgComoImagem(t)).not.toContain("\"");
  });
});
