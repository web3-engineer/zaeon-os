import { describe, expect, it } from "vitest";
import { avisoDaCopia, copiaLida, enderecoDaCopia, saiuDoAr } from "./copiaArquivada";

describe("cópia arquivada de uma página que saiu do ar", () => {
  it("só 404 e 410 contam como saiu do ar", () => {
    expect(saiuDoAr({ ok: false, status: 404 })).toBe(true); expect(saiuDoAr({ ok: false, status: 410 })).toBe(true);
    for (const status of [200, 301, 401, 403, 429, 500, 503]) expect(saiuDoAr({ ok: false, status })).toBe(false);
    expect(saiuDoAr({ ok: true, status: 404 })).toBe(false);
  });
  it("monta o endereço da cópia sem o trecho depois do #, e não pergunta ao arquivo o que pode levar dado da pessoa", () => {
    expect(enderecoDaCopia("https://exemplo.com/artigo/um#parte")).toBe("https://web.archive.org/web/2id_/https://exemplo.com/artigo/um");
    expect(enderecoDaCopia("http://exemplo.com/")).toBe("https://web.archive.org/web/2id_/http://exemplo.com/");
    for (const ruim of ["https://exemplo.com/a?token=abc", "https://fulano:senha@exemplo.com/a", "https://web.archive.org/web/2020/https://exemplo.com/", "ftp://exemplo.com/a", "nada", ""]) expect(enderecoDaCopia(ruim)).toBeNull();
  });
  it("reconhece uma captura datada e devolve o endereço que a pessoa consegue abrir", () => {
    expect(copiaLida("https://web.archive.org/web/20230514101500id_/https://exemplo.com/artigo/um")).toEqual({ url: "https://web.archive.org/web/20230514101500/https://exemplo.com/artigo/um", quando: "2023-05-14" });
    expect(copiaLida("https://web.archive.org/web/20190102030405/http://exemplo.com/")).toEqual({ url: "https://web.archive.org/web/20190102030405/http://exemplo.com/", quando: "2019-01-02" });
    for (const ruim of ["https://web.archive.org/web/2id_/https://exemplo.com/", "https://exemplo.com/web/20230514101500/https://x.com/", "https://web.archive.org/web/20231399101500/https://exemplo.com/", "https://web.archive.org/web/20230514101500/", ""]) expect(copiaLida(ruim)).toBeNull();
  });
  it("o aviso diz o endereço original, o que ele respondeu e a data da cópia", () => {
    const a = avisoDaCopia("https://exemplo.com/a", 404, { url: "x", quando: "2023-05-14" });
    expect(a).toContain("<https://exemplo.com/a>"); expect(a).toContain("respondeu 404"); expect(a).toContain("2023-05-14"); expect(a).toContain("desatualizada");
  });
});
