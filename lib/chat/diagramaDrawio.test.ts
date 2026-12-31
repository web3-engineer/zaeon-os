// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { camadas, fluxogramaParaDrawio, lerFluxograma, type Fluxo } from "./diagramaDrawio";

const M = `flowchart TD
  %% comentário
  A([Início]) --> B{"Tem conta?"}
  B -->|sim| C[Entrar]
  B -- não --> D[(Banco)]
  C & D --> E((Fim)); E -.-> A
  subgraph extra
    F[[Rotina]] === G[/Entrada/]
  end
  style A fill:#f00
  H`;
describe("fluxograma Mermaid para draw.io", () => {
  it("lê nós com as formas, setas com rótulo nos dois jeitos, cadeia, & e ponto e vírgula", () => {
    const f = lerFluxograma(M) as Fluxo; expect(f.direcao).toBe("TD");
    expect(f.nos.map((n) => `${n.id}:${n.forma}:${n.texto}`)).toEqual(["A:estadio:Início", "B:losango:Tem conta?", "C:ret:Entrar", "D:cilindro:Banco", "E:circulo:Fim", "F:subrotina:Rotina", "G:paralelogramo:Entrada", "H:ret:H"]);
    expect(f.arestas.map((a) => `${a.de}>${a.para}|${a.rotulo}|${a.ponta ? "p" : ""}${a.tracejada ? "t" : ""}${a.grossa ? "g" : ""}`)).toEqual(["A>B||p", "B>C|sim|p", "B>D|não|p", "C>E||p", "D>E||p", "E>A||pt", "F>G||g"]);
    expect((lerFluxograma("graph LR\n A --> B --> C\n A --- C") as Fluxo).arestas.map((a) => `${a.de}${a.para}${a.ponta ? ">" : "-"}`)).toEqual(["AB>", "BC>", "AC-"]);
  });
  it("camadas pelo caminho mais longo; ciclo não trava", () => {
    const c = camadas(lerFluxograma("flowchart TD\n A --> B --> C\n A --> C\n C --> A") as Fluxo); expect(c.get("A")! < 3 && c.get("C")! < 3).toBe(true);
    expect([...camadas(lerFluxograma("flowchart TD\n A --> B --> C\n A --> C") as Fluxo)]).toEqual([["A", 0], ["B", 1], ["C", 2]]);
  });
  it("o arquivo é XML bem formado, com um nó e uma seta por elemento, texto escapado e posição por camada", () => {
    const r = fluxogramaParaDrawio(M, 'Entrada <do> "site" & mais'); if (!r.ok) throw new Error(r.erro); expect(r).toMatchObject({ nos: 8, arestas: 7 });
    const doc = new DOMParser().parseFromString(r.xml, "application/xml"); expect(doc.querySelector("parsererror")).toBeNull();
    expect(doc.querySelector("diagram")!.getAttribute("name")).toBe('Entrada <do> "site" & mais'); expect(doc.querySelectorAll("mxCell[vertex='1']")).toHaveLength(8); expect(doc.querySelectorAll("mxCell[edge='1']")).toHaveLength(7);
    const cel = (v: string) => [...doc.querySelectorAll("mxCell[vertex='1']")].find((e) => e.getAttribute("value") === v)!, y = (v: string) => Number(cel(v).querySelector("mxGeometry")!.getAttribute("y"));
    expect(cel("Tem conta?").getAttribute("style")).toContain("rhombus"); expect(y("Início") < y("Tem conta?") && y("Tem conta?") < y("Entrar") && y("Entrar") === y("Banco") && y("Banco") < y("Fim")).toBe(true);
    const e = doc.querySelector("mxCell#e2")!; expect([e.getAttribute("value"), e.getAttribute("source"), e.getAttribute("target")]).toEqual(["sim", "n2", "n3"]); expect(doc.querySelector("mxCell#e6")!.getAttribute("style")).toContain("dashed=1");
    const lr = fluxogramaParaDrawio("graph LR\n A --> B"); if (!lr.ok) throw new Error(); const d2 = new DOMParser().parseFromString(lr.xml, "application/xml"), g = [...d2.querySelectorAll("mxGeometry[x]")]; expect(Number(g[0].getAttribute("x")) < Number(g[1].getAttribute("x")) && g[0].getAttribute("y") === g[1].getAttribute("y")).toBe(true);
  });
  it("recusa o que não é fluxograma e o vazio", () => {
    expect(fluxogramaParaDrawio("sequenceDiagram\n A->>B: oi")).toEqual({ ok: false, erro: "só fluxograma é convertido" }); expect(fluxogramaParaDrawio("flowchart TD\n")).toEqual({ ok: false, erro: "não achei nenhum nó no fluxograma" }); expect(fluxogramaParaDrawio("")).toMatchObject({ ok: false });
  });
});
