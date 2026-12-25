import { describe, expect, it, vi } from "vitest";
import { buscarEnciclopedia, paragrafosSobre } from "./enciclopedia";

const TEXTO = "The mitral valve is one of four valves.\n\n== Structure ==\nThe mitral valve has two leaflets, an anterior and a posterior leaflet, attached to the annulus.\n\nThe weather was nice that day and nobody noticed anything about it at all.";

describe("paragrafosSobre", () => {
  it("devolve primeiro o parágrafo que fala do que foi perguntado, sem títulos nem o que não tem relação", () => {
    const p = paragrafosSobre(TEXTO, "mitral valve leaflets", 2);
    expect(p[0]).toContain("two leaflets");
    expect(p.join(" ")).not.toContain("weather");
    expect(p.join(" ")).not.toContain("==");
  });
});

describe("buscarEnciclopedia", () => {
  it("procura e lê as páginas, com o pedido sem nada da pessoa", async () => {
    const f = vi.fn(async (u: string) => new Response(JSON.stringify(u.includes("list=search")
      ? { query: { search: [{ title: "Mitral valve" }] } }
      : { query: { pages: { 1: { title: "Mitral valve", extract: TEXTO } } } })));
    const r = await buscarEnciclopedia("mitral valve leaflets", { fetchImpl: f as never });
    expect(r[0]).toMatchObject({ titulo: "Mitral valve", url: "https://en.wikipedia.org/wiki/Mitral_valve" });
    expect(r[0]!.texto).toContain("two leaflets");
    expect(f.mock.calls.every(([u]) => new URL(u).hostname === "en.wikipedia.org")).toBe(true);
  });
  it("fora do ar, resposta estranha ou consulta vazia: lista vazia, sem lançar", async () => {
    expect(await buscarEnciclopedia("x y z", { fetchImpl: (async () => { throw new Error("fora"); }) as never })).toEqual([]);
    expect(await buscarEnciclopedia("x y z", { fetchImpl: (async () => new Response("<html>")) as never })).toEqual([]);
    expect(await buscarEnciclopedia("  ")).toEqual([]);
  });
});
