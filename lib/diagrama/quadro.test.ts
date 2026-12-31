import { describe, expect, it } from "vitest";
import { A_NO, L_NO, VAZIO, deslocarNo, lerMermaid, ligar, moldura, moverNo, paraMermaid, paraSvg, pontas, porNo, renomearNo, resumoDoQuadro, tirarLiga, tirarNo } from "./quadro";

const M = `flowchart TD
  %% pedido
  A[Pedido chega] --> B{Tem estoque?}
  B -->|sim| C(Separar)
  B -- não --> D["Avisar o <br/> cliente"]
  C --> E((Enviar)) --> F
  subgraph x
  style A fill:#f00
  E ==> F`;
describe("quadro de diagrama", () => {
  it("lê o fluxograma simples: blocos com o texto de cada forma, rótulos de seta, cadeias, e avisa o que ficou de fora", () => {
    const { quadro: q, avisos } = lerMermaid(M);
    expect(q.nos.map((n) => `${n.id}:${n.texto}`)).toEqual(["A:Pedido chega", "B:Tem estoque?", "C:Separar", "D:Avisar o cliente", "E:Enviar", "F:F"]);
    expect(q.ligas.map((l) => `${l.de}>${l.para}:${l.rotulo}`)).toEqual(["A>B:", "B>C:sim", "B>D:não", "C>E:", "E>F:"]);
    expect(avisos).toEqual(["Linha 7 ficou de fora (grupo ou estilo): subgraph x", "Linha 8 ficou de fora (grupo ou estilo): style A fill:#f00"]);
    expect(q.nos.map((n) => n.y)).toEqual([40, 160, 280, 280, 400, 520]); expect(q.nos.filter((n) => n.y === 280).map((n) => n.x)).toEqual([40, 260]);
    expect(lerMermaid("???\nA --> ").avisos).toEqual(["Linha 1 não foi entendida: ???", "Linha 2: seta sem destino."]); expect(lerMermaid("A --> B --> A").quadro.nos).toHaveLength(2);
  });
  it("edita: põe, move na grade, renomeia, liga sem repetir nem ligar em si, tira o bloco com as ligações dele", () => {
    let q = porNo(porNo(VAZIO, "Começo"), "  Fim\n "); expect(q.nos.map((n) => `${n.id}:${n.texto}:${n.x},${n.y}`)).toEqual(["b1:Começo:40,40", "b2:Fim:40,140"]);
    q = moverNo(q, "b2", 303, -50); expect(q.nos[1]).toMatchObject({ x: 300, y: 0 }); expect(deslocarNo(deslocarNo(q, "b2", 10, 0), "b2", 10, -10).nos[1]).toMatchObject({ x: 320, y: 0 }); q = renomearNo(q, "b1", "Início");
    q = ligar(q, "b1", "b2", "vai"); expect(ligar(q, "b1", "b2")).toBe(q); expect(ligar(q, "b1", "b1")).toBe(q); expect(ligar(q, "b1", "zz")).toBe(q);
    expect(resumoDoQuadro(q)).toBe("2 blocos e 1 ligação."); expect(resumoDoQuadro(porNo(q))).toBe("3 blocos e 1 ligação; 1 bloco solto."); expect(resumoDoQuadro(VAZIO)).toBe("Quadro vazio. Ponha um bloco ou traga um fluxograma.");
    expect(tirarLiga(q, "b1", "b2").ligas).toEqual([]); expect(tirarNo(q, "b2")).toEqual({ nos: [q.nos[0]], ligas: [] }); expect(porNo(tirarNo(q, "b1")).nos.map((n) => n.id)).toEqual(["b2", "b3"]);
  });
  it("a seta sai e chega na borda dos blocos", () => {
    const a = { id: "a", texto: "", x: 0, y: 0 }, b = { id: "b", texto: "", x: 0, y: 200 }, c = { id: "c", texto: "", x: 400, y: 0 };
    expect(pontas(a, b)).toEqual({ x1: L_NO / 2, y1: A_NO, x2: L_NO / 2, y2: 200 }); expect(pontas(a, c)).toEqual({ x1: L_NO, y1: A_NO / 2, x2: 400, y2: A_NO / 2 }); expect(pontas(a, a)).toEqual({ x1: 85, y1: 28, x2: 85, y2: 28 });
  });
  it("volta para Mermaid com nomes seguros e sai em SVG com o texto escapado", () => {
    let q = ligar(porNo(porNo(VAZIO, 'Ler "config" | env'), "<b>Subir</b> & testar"), "b1", "b2", "se ok|pronto");
    expect(paraMermaid(q)).toBe('flowchart TD\n  n1["Ler #quot;config#quot; / env"]\n  n2["<b>Subir</b> & testar"]\n  n1 -->|se ok/pronto| n2\n');
    const svg = paraSvg(q); expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 360"')).toBe(true); expect(svg).toContain("&lt;b&gt;Subir&lt;/b&gt; &amp; testar</title>"); expect(svg).not.toContain("<b>"); expect(svg).toContain('marker-end="url(#ponta)"'); expect(svg).toContain(">se ok|pronto</text>");
    q = moverNo(q, "b2", 900, 500); expect(moldura(q)).toEqual({ l: 1110, a: 596 });
    const volta = lerMermaid(paraMermaid(q)).quadro; expect(volta.nos.map((n) => n.texto)).toEqual(['Ler "config" / env', "<b>Subir</b> & testar"]); expect(volta.ligas).toHaveLength(1);
  });
});
