import { describe, expect, it } from "vitest";
import { emCitacoes, lerReferencias, nomeDireto, resumoDaImportacao, semLatex } from "./importarReferencias";

const BIB = `@comment{exportado}
@article{silva2020,
  author = {Silva, Jo{\\~a}o and Maria de Souza},
  title = {Fotoss{\\'\\i}ntese em {C4}: uma revis{\\~a}o},
  journal = "Revista Brasileira de Bot\\^anica",
  year = 2020,
  doi = {https://doi.org/10.1000/abc.123},
  url = {https://exemplo.org/artigo}
}
@book{semtitulo, author = {Ninguém}, year = {1999}}
@inproceedings{lee21, title={Deep {L}earning}, author={Lee, Ann}, booktitle={Proc. X}, date={2021-05-01}, url={javascript:alert(1)}}`;
const RIS = `TY  - JOUR\nAU  - Costa, Ana\nAU  - Lima, Beto\nTI  - Águas do semiárido\nJO  - Ciência Hoje\nPY  - 2019/03/01\nDO  - 10.5555/xyz\nUR  - https://exemplo.org/a\nER  - \nTY  - BOOK\nAU  - Sem Título\nER  - \nTY  - RPRT\nT1  - Relatório sem fim`;

describe("importar referências de um gerenciador", () => {
  it("lê BibTeX: chaves dentro do valor, aspas, número solto, acento do LaTeX, autor invertido, DOI dentro de endereço", () => {
    const l = lerReferencias(BIB);
    expect(l).toMatchObject({ formato: "bibtex", ignoradas: 1, cortado: false });
    expect(l.refs[0]).toEqual({ titulo: "Fotossíntese em C4: uma revisão", autores: ["João Silva", "Maria de Souza"], ano: 2020, veiculo: "Revista Brasileira de Botânica", doi: "10.1000/abc.123", url: "https://exemplo.org/artigo" });
    expect(l.refs[1]).toEqual({ titulo: "Deep Learning", autores: ["Ann Lee"], ano: 2021, veiculo: "Proc. X", doi: undefined, url: undefined }); // endereço que não é http(s) não entra
    expect(semLatex("Jos{\\'e} \\& Fran\\c{c}a \\textit{x}")).toBe("José & França x"); expect(nomeDireto("  Silva,  Ana ")).toBe("Ana Silva");
  });

  it("lê RIS: vários autores, ano dentro da data, entrada sem título fica de fora, a última sem ER ainda vale", () => {
    const l = lerReferencias(RIS);
    expect(l).toMatchObject({ formato: "ris", ignoradas: 1 });
    expect(l.refs).toEqual([{ titulo: "Águas do semiárido", autores: ["Ana Costa", "Beto Lima"], ano: 2019, veiculo: "Ciência Hoje", doi: "10.5555/xyz", url: "https://exemplo.org/a" }, { titulo: "Relatório sem fim", autores: [], ano: undefined, veiculo: undefined, doi: undefined, url: undefined }]);
  });

  it("o que não é BibTeX nem RIS não vira nada, e o recado diz o que fazer", () => {
    for (const x of ["", "texto qualquer", "a,b\n1,2", undefined as never]) expect(lerReferencias(x)).toMatchObject({ formato: null, refs: [] });
    expect(resumoDaImportacao(lerReferencias("oi"), 0)).toContain("BibTeX (.bib) ou RIS (.ris)");
  });

  it("vira citação salva em ABNT, sem repetir, marcando a que está incompleta", () => {
    const l = lerReferencias(RIS + "\nER  - \n" + RIS), c = emCitacoes(l.refs, 1000);
    expect(c.map((x) => x.id)).toEqual(["10.5555/xyz", "imp:relatório-sem-fim:sd"]);
    expect(c[0]).toMatchObject({ title: "Águas do semiárido", year: 2019, doi: "10.5555/xyz", savedAt: 1000, incomplete: false }); expect(c[0].abnt).toContain("COSTA"); expect(c[0].abnt).toContain("2019");
    expect(c[1].incomplete).toBe(true);
    expect(resumoDaImportacao(l, 2)).toBe("4 referências lidas (RIS), 2 novas. 2 sem título ficaram de fora.");
  });
});
