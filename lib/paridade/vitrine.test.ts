import { describe, expect, it } from "vitest";
import { PILARES } from "./diagnostico";
import { ROTAS_FECHADAS, ROTAS_PUBLICAS, SITE, dadosEstruturados, jsonParaScript, linkDoArquivo, porArea, textoParaAgentes } from "./vitrine";
import { vitrineDoServidor } from "./doServidor";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { existsSync } from "node:fs";

describe("o que a Zaeon diz de si para buscadores e agentes", () => {
  it("o texto para agentes traz cada pilar com o link do arquivo, as ferramentas e os limites", () => {
    const t = textoParaAgentes({ pilares: PILARES, ferramentas: [{ nome: "calcular", faz: "faz contas\ncom precisão" }], skills: 55 });
    expect(t.startsWith("# Zaeon\n\n> ")).toBe(true);
    for (const p of PILARES) { expect(t).toContain(p.afirmacao); for (const a of p.arquivos) expect(t).toContain(linkDoArquivo(a)); }
    expect(t).toContain("- `calcular`: faz contas com precisão"); expect(t).toContain("(1, mais 55 skills)"); expect(t).toContain("## Limites"); expect(t).toContain("--conferir");
    expect(textoParaAgentes({ pilares: PILARES, ferramentas: [], skills: 0 })).not.toContain("Ferramentas que o agente chama");
  });

  it("agrupa por área sem perder pilar, e os dados estruturados listam os recursos sem fechar a etiqueta de script", () => {
    expect(porArea().flatMap((g) => g.pilares)).toHaveLength(PILARES.length); expect(porArea()[0].area).toBe("Pesquisa");
    const d = dadosEstruturados({ pilares: PILARES }, { titulo: "T", descricao: "D </script><b>" }) as { "@graph": Record<string, unknown>[] };
    const app = d["@graph"].find((n) => n["@type"] === "SoftwareApplication")!;
    expect(app.featureList).toEqual(PILARES.map((p) => p.afirmacao)); expect(app.codeRepository).toMatch(/^https:\/\/github\.com\//);
    const s = jsonParaScript(d); expect(s).not.toContain("<"); expect(JSON.parse(s)["@graph"]).toHaveLength(3);
  });

  it("robots e mapa do site: o público entra, dados e áreas com conta ficam de fora, e toda rota pública tem página", () => {
    const r = robots(), regra = (Array.isArray(r.rules) ? r.rules : [r.rules])[0];
    expect(regra.allow).toBe("/"); expect(regra.disallow).toEqual(expect.arrayContaining(["/api/", "/workstation/", "/zz-"])); expect(r.sitemap).toBe(`${SITE}/sitemap.xml`);
    const urls = sitemap().map((u) => u.url); expect(urls[0]).toBe(SITE); expect(urls).toContain(`${SITE}/capacidades`); expect(new Set(urls).size).toBe(urls.length);
    for (const { rota } of ROTAS_PUBLICAS) {
      expect(ROTAS_FECHADAS.some((f) => rota.startsWith(f)), rota).toBe(false);
      expect(existsSync(`app${rota === "/" ? "" : rota}/page.tsx`), rota).toBe(true);
    }
  });

  it("NO SERVIDOR DE VERDADE: a vitrine só mostra ferramenta da casa que está no ar, com frase", () => {
    const v = vitrineDoServidor();
    expect(v.ferramentas.length).toBeGreaterThan(20); expect(v.skills).toBeGreaterThanOrEqual(50);
    expect(v.ferramentas.every((f) => f.faz && !f.nome.startsWith("mcp:"))).toBe(true);
    expect(v.ferramentas.map((f) => f.nome)).toEqual(expect.arrayContaining(["literature_search", "rigor_do_texto", "constante_fisica"]));
  });
});
