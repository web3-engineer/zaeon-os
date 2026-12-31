import { describe, expect, it } from "vitest";
import { MAX_MARCAS, ancora, figuraMarcada, imagemAceita, legenda, lerMarcas, marcasEmSvg, porMarca, resumoDasMarcas, rotular, tirarMarca, type Marca } from "./marcarImagem";

const PNG = "data:image/png;base64,iVBORw0KGgo=";
describe("marcar uma imagem", () => {
  it("põe ponto, seta e caixa com número em ordem; rotula, tira e renumera", () => {
    let ms: Marca[] = porMarca([], { tipo: "ponto", x: 0.25, y: 0.5 }); ms = porMarca(ms, { tipo: "seta", x: 0.1, y: 0.1, x2: 0.4, y2: 0.3, rotulo: "  entrada\nde ar " }); ms = porMarca(ms, { tipo: "caixa", x: 0.9, y: 0.8, x2: 0.6, y2: 0.5 });
    expect(ms.map((m) => `${m.id}:${m.tipo}:${m.rotulo}`)).toEqual(["1:ponto:", "2:seta:entrada de ar", "3:caixa:"]); expect(ms[0]).not.toHaveProperty("x2"); expect(ancora(ms[2])).toEqual({ x: 0.6, y: 0.5 });
    ms = rotular(ms, 1, "válvula"); expect(legenda(ms)).toBe("1. válvula\n2. entrada de ar\n3. (sem rótulo)"); expect(resumoDasMarcas(ms)).toBe("3 marcas, 1 sem rótulo.");
    ms = tirarMarca(ms, 1); expect(ms.map((m) => `${m.id}:${m.tipo}`)).toEqual(["1:seta", "2:caixa"]); expect(resumoDasMarcas([])).toBe("Nenhuma marca ainda. Toque na imagem para pôr a primeira.");
  });
  it("prende as posições na imagem, recusa seta sem tamanho e para no teto", () => {
    expect(porMarca([], { tipo: "ponto", x: -3, y: 9 })[0]).toMatchObject({ x: 0, y: 1 }); expect(porMarca([], { tipo: "seta", x: 0.5, y: 0.5, x2: 0.501, y2: 0.5 })).toEqual([]);
    let ms: Marca[] = []; for (let i = 0; i < MAX_MARCAS + 5; i++) ms = porMarca(ms, { tipo: "ponto", x: i / 100, y: 0 }); expect(ms).toHaveLength(MAX_MARCAS); expect(resumoDasMarcas(ms)).toBe(`40 marcas, 40 sem rótulo; chegou ao teto de 40.`);
  });
  it("o que vem de fora não é confiado: tipo estranho sai, número ruim vira zero, rótulo é limpo", () => {
    expect(lerMarcas([{ tipo: "ponto", x: "a", y: 0.2, rotulo: 7 }, { tipo: "raio", x: 0, y: 0 }, null, { tipo: "caixa", x: 0.1, y: 0.1, x2: 2, y2: NaN, rotulo: "a".repeat(300) }])).toEqual([{ id: 1, tipo: "ponto", x: 0, y: 0.2, rotulo: "" }, { id: 2, tipo: "caixa", x: 0.1, y: 0.1, x2: 1, y2: 0, rotulo: "a".repeat(120) }]);
    expect(lerMarcas("x")).toEqual([]);
  });
  it("só aceita imagem de pontos embutida", () => {
    expect(imagemAceita(PNG)).toBe(true); expect(imagemAceita("data:image/jpeg;base64,AAAA")).toBe(true);
    for (const ruim of ["https://exemplo.test/a.png", "data:image/svg+xml;base64,AAAA", "data:text/html;base64,AAAA", 'data:image/png;base64,AA"><script>', "", null]) expect(imagemAceita(ruim)).toBe(false);
  });
  it("desenha as marcas e monta a figura com a imagem embutida e a legenda, escapando o texto", () => {
    const ms = lerMarcas([{ tipo: "ponto", x: 0.5, y: 0.5, rotulo: "<b>núcleo</b> & \"casca\"" }, { tipo: "seta", x: 0, y: 0, x2: 1, y2: 1, rotulo: "fluxo" }, { tipo: "caixa", x: 0.2, y: 0.2, x2: 0.4, y2: 0.6, rotulo: "" }]);
    const g = marcasEmSvg(ms, 1000, 500);
    expect(g).toContain('<circle cx="500" cy="250" r="11"'); expect(g).toContain('<line x1="0" y1="0" x2="1000" y2="500" stroke="#e11d48"'); expect(g).toContain("<polygon points=\"1000,500 "); expect(g).toContain('<rect x="200" y="100" width="200" height="200" fill="none" stroke="#e11d48"'); expect(g).not.toContain("<b>");
    const fig = figuraMarcada(PNG, 1000, 500, ms, "Célula");
    expect(fig.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 608" width="1000" height="608" role="img"><title>Célula</title>')).toBe(true); expect(fig).toContain(`<image href="${PNG}" width="1000" height="500"/>`);
    expect(fig).toContain(">1. &lt;b&gt;núcleo&lt;/b&gt; &amp; &quot;casca&quot;</text>"); expect(fig).toContain(">3. (sem rótulo)</text>"); expect(fig.match(/<script/g)).toBeNull();
    expect(figuraMarcada("https://exemplo.test/a.png", 10, 10, ms)).toBe(""); expect(figuraMarcada(PNG, 0, 10, ms)).toBe(""); expect(figuraMarcada(PNG, 100, 50, [])).toContain('viewBox="0 0 100 50"');
  });
});
