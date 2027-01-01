import { describe, expect, it } from "vitest";
import { casa, esperaDe, grupoDe, lerRobots, podeLer } from "./robots";

const R = `# exemplo
User-agent: *
Disallow: /privado/
Allow: /privado/aberto/
Disallow: /*.pdf$
Disallow: /busca
Crawl-delay: 2

User-agent: ZaeonLeitor
User-agent: outro-robo
Disallow: /so-para-nos
Crawl-delay: 30

User-agent: malvado
Disallow: /
`;
describe("robots.txt", () => {
  it("lê grupos, com vários agentes por grupo, comentário e espera com teto", () => {
    const g = lerRobots(R);
    expect(g.map((x) => x.agentes)).toEqual([["*"], ["zaeonleitor", "outro-robo"], ["malvado"]]); expect(g[0].regras).toHaveLength(4); expect(g[0].espera).toBe(2); expect(g[1].espera).toBe(10);
    expect(lerRobots("Disallow: /x\nlixo sem dois pontos\n")).toEqual([]); expect(lerRobots("")).toEqual([]);
  });
  it("o grupo com o nosso nome manda; sem ele vale o *; sem nenhum, tudo pode", () => {
    const g = lerRobots(R);
    expect(grupoDe(g, "ZaeonLeitor/1.0")!.regras).toEqual([{ permite: false, caminho: "/so-para-nos" }]);
    expect(podeLer(g, "ZaeonLeitor/1.0", "/so-para-nos/x")).toBe(false); expect(podeLer(g, "ZaeonLeitor/1.0", "/privado/")).toBe(true); // o grupo próprio substitui o *
    expect(podeLer(g, "Desconhecido", "/privado/x")).toBe(false); expect(podeLer(g, "malvado", "/qualquer")).toBe(false); expect(podeLer(g, "malvado", "/robots.txt")).toBe(true);
    expect(podeLer(lerRobots("User-agent: x\nDisallow: /"), "ZaeonLeitor", "/a")).toBe(true); expect(podeLer([], "ZaeonLeitor", "/a")).toBe(true);
    expect(esperaDe(g, "ZaeonLeitor")).toBe(10); expect(esperaDe(g, "Desconhecido")).toBe(2); expect(esperaDe([], "x")).toBe(0);
    expect(podeLer(lerRobots("User-agent: *\nDisallow:\n"), "x", "/a")).toBe(true); // Disallow vazio = tudo pode
    const dois = lerRobots("User-agent: *\nDisallow: /a\n\nUser-agent: *\nDisallow: /b\n"); expect(podeLer(dois, "x", "/a")).toBe(false); expect(podeLer(dois, "x", "/b")).toBe(false);
  });
  it("vale a regra mais longa que casa; no empate, Allow; * e $ funcionam", () => {
    const g = lerRobots(R), u = "Desconhecido";
    expect(podeLer(g, u, "/privado/aberto/pagina")).toBe(true); expect(podeLer(g, u, "/privado/fechado")).toBe(false); expect(podeLer(g, u, "/publico")).toBe(true);
    expect(podeLer(g, u, "/doc/artigo.pdf")).toBe(false); expect(podeLer(g, u, "/doc/artigo.pdf?baixar=1")).toBe(true); expect(podeLer(g, u, "/busca?q=x")).toBe(false); expect(podeLer(g, u, "")).toBe(true);
    expect(podeLer(lerRobots("User-agent: *\nDisallow: /a\nAllow: /a\n"), u, "/a")).toBe(true);
    expect(casa("/a*/c", "/abb/c/d")).toBe(true); expect(casa("/a*/c$", "/abb/c/d")).toBe(false); expect(casa("/a*/c$", "/abb/c")).toBe(true); expect(casa("/x$", "/x")).toBe(true); expect(casa("/x$", "/xy")).toBe(false);
    expect(casa("*", "/tudo")).toBe(true); expect(casa("/a**b", "/a-b")).toBe(true); expect(casa("/a*b*c", "/a1c2b")).toBe(false); expect(casa("/*ab$", "/aab")).toBe(true); expect(casa("/ab*ab$", "/ab")).toBe(false);
  });
  it("arquivo hostil não custa caro: teto de regras e padrões cheios de * em tempo curto", () => {
    const muitas = lerRobots("User-agent: *\n" + "Disallow: /x\n".repeat(50_000)); expect(muitas[0].regras).toHaveLength(2000);
    const t0 = Date.now(), ruim = lerRobots("User-agent: *\n" + `Disallow: /${"a*".repeat(240)}b\n`.repeat(2000));
    expect(podeLer(ruim, "x", "/" + "a".repeat(8000))).toBe(true); expect(ruim[0].regras.every((r) => r.caminho.endsWith("b"))).toBe(true); // o corte em 500 KB não deixa regra pela metade expect(Date.now() - t0).toBeLessThan(2000);
    expect(lerRobots("User-agent: *\nDisallow: /" + "y".repeat(600))[0].regras).toEqual([]);
  });
});
