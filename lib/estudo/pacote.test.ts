import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { arquivosDoPacote, nomeDoPacote, pacoteBytes, pacoteZip, slidesParaOPacote } from "./pacote";
import { ESTUDO_EXATAS } from "./exemploExatas";
import { resumoDoEstudo } from "./resultado";
import type { Arquivo } from "./tipos";

const arvore = ESTUDO_EXATAS.arvore, arqs = (id: string) => ESTUDO_EXATAS.arquivos.filter((a) => a.noId === id) as unknown as Arquivo[];
const base = { titulo: "Física: Exatas", arvore, resultados: {}, arquivosDa: arqs, agora: Date.UTC(2026, 11, 31, 12), data: "31/12/2026" };
const primeiraLicao = () => resumoDoEstudo(arvore, new Set(), {}, arqs).fases.flatMap((f) => f.licoes)[0]!.id;

describe("pacote do estudo", () => {
  it("sem lição feita não leva a agenda; o LEIA-ME só cita o que entrou", () => {
    const as = arquivosDoPacote({ ...base, resumo: resumoDoEstudo(arvore, new Set(), {}, arqs) });
    expect(as.map((a) => a.nome)).toEqual(["LEIA-ME.txt", "estudo.md", "estudo.html", "infografico.svg", "cartoes-anki.txt"]);
    const leia = as[0]!.texto; expect(leia).toContain("- cartoes-anki.txt:"); expect(leia).not.toContain("revisao.ics"); expect(leia.startsWith("Física: Exatas\n")).toBe(true);
    expect(as[1]!.texto.startsWith("# Física: Exatas")).toBe(true); expect(as[2]!.texto).toContain("<html"); expect(as[3]!.texto.startsWith("<svg")).toBe(true);
  });
  it("com lição feita leva a agenda; estudo sem pergunta não leva cartões", () => {
    const com = arquivosDoPacote({ ...base, resumo: resumoDoEstudo(arvore, new Set([primeiraLicao()]), {}, arqs) });
    expect(com.map((a) => a.nome)).toContain("revisao.ics"); expect(com.find((a) => a.nome === "revisao.ics")!.texto).toContain("BEGIN:VCALENDAR");
    const sem = arquivosDoPacote({ ...base, arquivosDa: () => [], resumo: resumoDoEstudo(arvore, new Set(), {}, () => []) });
    expect(sem.map((a) => a.nome)).not.toContain("cartoes-anki.txt");
  });
  it("o ZIP abre e devolve os mesmos textos; o nome do arquivo é limpo", async () => {
    const as = arquivosDoPacote({ ...base, resumo: resumoDoEstudo(arvore, new Set(), {}, arqs) });
    const bytes = await pacoteBytes(as, base.agora), blob = await pacoteZip(as, base.agora);
    expect(blob.type).toBe("application/zip"); expect(blob.size).toBe(bytes.byteLength); expect(await pacoteBytes(as, base.agora)).toEqual(bytes);
    const zip = await JSZip.loadAsync(bytes);
    expect(Object.keys(zip.files).sort()).toEqual(as.map((a) => a.nome).sort());
    expect(await zip.file("LEIA-ME.txt")!.async("string")).toBe(as[0]!.texto); expect(await zip.file("estudo.md")!.async("string")).toBe(as[1]!.texto);
    expect(nomeDoPacote("Física: Exatas")).toBe("fisica-exatas-pacote.zip");
  });
  it("com os slides, o pacote leva slides.pptx como arquivo de verdade (um ZIP dentro do ZIP) e o LEIA-ME o cita", async () => {
    const resumo = resumoDoEstudo(arvore, new Set(), {}, arqs), slides = await slidesParaOPacote(base.titulo, resumo, base.agora, base.data);
    expect(slides && [...slides.slice(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04]);
    const as = arquivosDoPacote({ ...base, resumo, slides });
    expect(as.at(-1)!.nome).toBe("slides.pptx"); expect(as[0]!.texto).toContain("- slides.pptx: o estudo em apresentação");
    const zip = await JSZip.loadAsync(await pacoteBytes(as, base.agora)), dentro = await zip.file("slides.pptx")!.async("uint8array");
    expect(dentro.length).toBe(slides!.length);
    const pptx = await JSZip.loadAsync(dentro); expect(await pptx.file("ppt/slides/slide1.xml")!.async("string")).toContain("Física: Exatas");
    expect(arquivosDoPacote({ ...base, resumo }).map((a) => a.nome)).not.toContain("slides.pptx");
  });
});
