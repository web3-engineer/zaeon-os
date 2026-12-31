// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { MAX_PONTOS, MAX_SLIDES, nomeDosSlides, partesDoPptx, pptxBytes, slideEmXml, slidesDoEstudo } from "./slides";
import { ESTUDO_EXATAS } from "./exemploExatas";
import { resumoDoEstudo, type LicaoNoResumo, type ResumoDoEstudo } from "./resultado";
import type { Arquivo } from "./tipos";

const arvore = ESTUDO_EXATAS.arvore, arqs = (id: string) => ESTUDO_EXATAS.arquivos.filter((a) => a.noId === id) as unknown as Arquivo[];
const resumo = () => resumoDoEstudo(arvore, new Set(), {}, arqs);
const xml = (t: string) => new DOMParser().parseFromString(t, "application/xml");
const licao = (i: number, topicos: string[]): LicaoNoResumo => ({ id: `l${i}`, numero: `1.${i}`, titulo: `Lição ${i}`, feita: false, aberta: true, vistos: 0, total: 1, seg: 0, topicos, perguntas: [] });
const falso = (n: number, topicos = ["um ponto"]): ResumoDoEstudo => ({ fases: [{ id: "f", titulo: "Fase única", licoes: Array.from({ length: n }, (_, i) => licao(i + 1, topicos)) }], licoes: n, feitas: 0, seg: 0, respondidas: 0, dePrimeira: 0 });

describe("slides do estudo", () => {
  it("capa, o que o estudo cobre, um slide por lição com pontos, e como a pessoa foi no fim", () => {
    const r = resumo(), s = slidesDoEstudo("Física: Exatas", r, { data: "31/12/2026" });
    expect(s[0]).toEqual({ tipo: "capa", titulo: "Física: Exatas", sub: "Estudo feito na Zaeon, 31/12/2026", pontos: [] });
    expect(s[1]!.titulo).toBe("O que este estudo cobre"); expect(s[1]!.pontos[0]).toMatch(/^1\. .+ \(\d+ (lição|lições)\)$/);
    const comPontos = r.fases.flatMap((f) => f.licoes).filter((l) => l.topicos.length);
    expect(s.filter((x) => x.sub && x.tipo === "lista").length).toBe(comPontos.length);
    const f0 = r.fases.filter((f) => f.licoes.length)[0]!; expect(s[2]!.titulo).toBe(f0.titulo); expect(s[2]!.pontos[0]).toBe(`${f0.licoes[0]!.numero} ${f0.licoes[0]!.titulo}`);
    expect(s.at(-1)!.tipo).toBe("numeros"); expect(s.at(-1)!.pontos[0]).toBe(`0 de ${r.licoes} lições feitas`);
    for (const x of s) expect(x.pontos.length).toBeLessThanOrEqual(8);
  });
  it("lição sem ponto não vira slide; ponto longo é cortado; no máximo 5 pontos por lição e 60 slides, com o aviso do que ficou de fora", () => {
    const sem = slidesDoEstudo("T", falso(3, [])); expect(sem.map((x) => x.titulo)).toEqual(["T", "O que este estudo cobre", "Fase única", "Como você foi"]); expect(sem[2]!.pontos).toEqual(["1.1 Lição 1", "1.2 Lição 2", "1.3 Lição 3"]);
    const um = slidesDoEstudo("T", falso(1, Array.from({ length: 9 }, (_, i) => `ponto ${i} ${"x".repeat(300)}`)))[3]!;
    expect(um.pontos.length).toBe(MAX_PONTOS); expect(um.pontos[0]!.length).toBeLessThanOrEqual(170); expect(um.pontos[0]!.endsWith("…")).toBe(true);
    const muitos = slidesDoEstudo("T", falso(100));
    expect(muitos.length).toBe(MAX_SLIDES); expect(muitos.at(-1)!.pontos.at(-1)).toBe("56 lições ficaram sem slide próprio nesta apresentação: o estudo inteiro está no arquivo de texto.");
    expect(slidesDoEstudo("", falso(0))[0]!.titulo).toBe("Estudo");
  });
  it("todas as partes são XML bem formado, cada slide está declarado nos tipos e nas relações, e texto com sinais é escapado", () => {
    const s = slidesDoEstudo('A & B <"teste">\u0001', resumo()), partes = partesDoPptx(s);
    for (const [caminho, t] of Object.entries(partes)) expect(xml(t).querySelector("parsererror"), caminho).toBeNull();
    const tipos = partes["[Content_Types].xml"]!, relacoes = xml(partes["ppt/_rels/presentation.xml.rels"]!), pres = xml(partes["ppt/presentation.xml"]!);
    const ids = [...pres.getElementsByTagName("p:sldId")].map((e) => e.getAttribute("r:id"));
    expect(ids.length).toBe(s.length);
    s.forEach((_, i) => {
      expect(tipos).toContain(`PartName="/ppt/slides/slide${i + 1}.xml"`); expect(partes[`ppt/slides/_rels/slide${i + 1}.xml.rels`]).toContain("../slideLayouts/slideLayout1.xml");
      const rel = [...relacoes.getElementsByTagName("Relationship")].find((e) => e.getAttribute("Id") === ids[i]); expect(rel?.getAttribute("Target")).toBe(`slides/slide${i + 1}.xml`);
    });
    const capa = xml(partes["ppt/slides/slide1.xml"]!); expect(capa.getElementsByTagName("a:t")[0]!.textContent).toBe('A & B <"teste">');
    expect(new Set([...capa.getElementsByTagName("p:cNvPr")].map((e) => e.getAttribute("id"))).size).toBe(capa.getElementsByTagName("p:cNvPr").length);
    expect(slideEmXml({ tipo: "lista", titulo: "T", pontos: ["a", "b"] }, 2, 5)).toContain("<a:t>2 de 5</a:t>");
  });
  it("o arquivo fecha como ZIP com a lista de tipos em primeiro e abre de volta com os mesmos slides", async () => {
    const s = slidesDoEstudo("Física: Exatas", resumo()), b = await pptxBytes(s, Date.UTC(2026, 11, 31, 12));
    expect([...b.slice(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04]);
    const zip = await JSZip.loadAsync(b), nomes = Object.keys(zip.files);
    expect(nomes[0]).toBe("[Content_Types].xml"); expect(nomes.filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).length).toBe(s.length);
    expect(await zip.file("ppt/slides/slide1.xml")!.async("string")).toContain("Física: Exatas");
    expect(nomeDosSlides("Física: Exatas")).toMatch(/-slides\.pptx$/);
  });
});
