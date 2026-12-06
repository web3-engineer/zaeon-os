import { describe, expect, it } from "vitest";
import { arvoreDoTema, buscaDoVideo, forumOn, idDoYoutube, subarvore, temasDoFeed } from "./forum";
import { lerCards, sanitizarCard, type CardEstudo } from "./board";

const c = (id: string, extra: Partial<CardEstudo> = {}): CardEstudo => ({ id, tipo: "nota", x: 0, y: 0, w: 260, ...extra });
const ids = (cs: { id: string }[]) => cs.map((k) => k.id);

describe("fórum — a ordem do feed", () => {
  it("o mais novo em cima; sem `em` conta 0 e desempata pela posição", () => {
    expect(ids(temasDoFeed([c("a", { em: 1 }), c("b", { em: 3 }), c("c"), c("d", { pai: "b" })]))).toEqual(["b", "a", "c"]);
    expect(ids(temasDoFeed([c("x"), c("y")]))).toEqual(["y", "x"]);
  });
  it("card com pai que não existe vira tema", () => {
    expect(ids(temasDoFeed([c("a"), c("b", { pai: "z" })]))).toEqual(["b", "a"]);
  });
  it("um laço de pais não trava e dá um tema só", () => {
    const cs = [c("g", { pai: "h" }), c("h", { pai: "g" }), c("i", { pai: "g" })];
    expect(ids(temasDoFeed(cs))).toEqual(["g"]);
    expect(arvoreDoTema(cs, "g").map((n) => [n.card.id, n.nivel])).toEqual([["h", 1], ["i", 1]]);
  });
});

describe("fórum — os subcards", () => {
  const cs = [c("b", { em: 1 }), c("d", { pai: "b", em: 2 }), c("e", { pai: "d", em: 3 }), c("f", { pai: "b", em: 4 })];
  it("em pré-ordem, recuados pelo nível", () => {
    expect(arvoreDoTema(cs, "b").map((n) => [n.card.id, n.nivel])).toEqual([["d", 1], ["e", 2], ["f", 1]]);
  });
  it("a subárvore leva o card e todos os descendentes", () => {
    expect(subarvore(cs, "b")).toEqual(["b", "d", "e", "f"]);
    expect(subarvore(cs, "d")).toEqual(["d", "e"]);
  });
});

describe("fórum — vídeos", () => {
  it("tira o id do YouTube dos links e recusa o resto", () => {
    expect(idDoYoutube("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1")).toBe("dQw4w9WgXcQ");
    expect(idDoYoutube("https://youtu.be/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(idDoYoutube("https://m.youtube.com/shorts/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(idDoYoutube("https://vimeo.com/1")).toBeNull();
    expect(idDoYoutube("javascript:alert(1)")).toBeNull();
    expect(idDoYoutube("https://www.youtube.com/watch?v=curto")).toBeNull();
  });
  it("a busca leva o assunto, o tema de cima e o que faltou", () => {
    const q = buscaDoVideo({ titulo: "Fotossíntese" }, { titulo: "Biologia" }, ["mais curto"]);
    expect(q).toContain("Fotossíntese"); expect(q).toContain("Biologia"); expect(q).toContain("mais curto");
    expect(buscaDoVideo({ corpo: "x".repeat(300) }).length).toBe(120);
  });
  it("o card de vídeo só existe com um id válido; `em` é guardado", () => {
    expect(sanitizarCard({ id: "v1", tipo: "video", x: 0, y: 0, video: { id: "dQw4w9WgXcQ", titulo: "t" }, em: 5.4 })).toMatchObject({ video: { id: "dQw4w9WgXcQ", titulo: "t" }, em: 5 });
    expect(sanitizarCard({ id: "v1", tipo: "video", x: 0, y: 0, video: { id: "<script>" } })).toBeNull();
    expect(lerCards([{ id: "v1", tipo: "video", x: 0, y: 0 }])).toEqual([]);
  });
});

describe("fórum — a flag", () => {
  it("só com FORUM_ESTUDOS=1", () => {
    expect(forumOn({ FORUM_ESTUDOS: "1" })).toBe(true);
    expect(forumOn({})).toBe(false);
  });
});
