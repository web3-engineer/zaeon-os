import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { NoEstudo } from "@/lib/estudo/tipos";
import { capaDoVisual, enderecoDoVisual, palcoDoVisual, parteDoVisual, SLUG_DO_VISOR, VISUAIS, visualDaCena, visualDoModulo, visualDoSlug, visualPara } from "./acervo";

const modulo = (titulo: string, ...licoes: string[]): NoEstudo => ({ id: "m", tipo: "modulo", titulo, filhos: licoes.map((t, i) => ({ id: `l${i}`, tipo: "licao", titulo: t, filhos: [] })) });
const noSite = (caminho: string) => join(process.cwd(), "public", caminho);

describe("acervo de visuais 3D", () => {
  it("cada ficha é coerente: slug limpo, vistas e partes sem repetição, toda parte numa vista que existe", () => {
    expect(new Set(VISUAIS.map((v) => v.slug)).size).toBe(VISUAIS.length);
    for (const v of VISUAIS) {
      expect(v.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(v.vistas.length).toBeGreaterThan(0);
      expect(new Set(v.partes.map((p) => p.id)).size).toBe(v.partes.length);
      for (const p of v.partes) {
        expect(p.id).toMatch(/^[a-z0-9]+$/);
        expect(v.vistas.some((x) => x.id === p.vista)).toBe(true);
        expect(p.nome.length).toBeGreaterThan(1);
        expect(p.texto.length).toBeGreaterThan(20);
      }
      for (const x of v.vistas) expect(v.partes.some((p) => p.vista === x.id)).toBe(true);
      // os assuntos já vêm como a comparação precisa: minúsculos e sem acento
      for (const a of v.assuntos) expect(a).toMatch(/^[a-z0-9]+( [a-z0-9]+)*$/);
    }
  });

  it("toda ficha tem a cena instalada no site: palco, tocador, cena, capa e o motor que a cena pede", () => {
    for (const v of VISUAIS) {
      const pasta = `visual3d/cenas/${v.slug}`;
      for (const a of ["index.html", "site.js", "film.json", "capa.png"]) expect(existsSync(noSite(`${pasta}/${a}`)), `${pasta}/${a}`).toBe(true);
      const cena = JSON.parse(readFileSync(noSite(`${pasta}/film.json`), "utf8")) as { engine: string; film: { code: string } };
      expect(cena.engine).toMatch(/^\.\.\/\.\.\/motor\/whole-[a-f0-9]{8,40}\/$/);
      const motor = `visual3d/motor/${cena.engine.split("/")[3]}`;
      for (const a of ["start.js", "raea.js", "three-webgpu.js"]) expect(existsSync(noSite(`${motor}/${a}`)), `${motor}/${a}`).toBe(true);
      // a cena conhece cada parte da ficha (o id aparece no código dela): um nome trocado não passa calado
      for (const p of v.partes) expect(new RegExp(`["'\`]${p.id}["'\`]`).test(cena.film.code), `a cena não conhece a parte ${p.id}`).toBe(true);
    }
    expect(existsSync(noSite("visual3d/palco.js"))).toBe(true);
    expect(existsSync(noSite("visual3d/motor/LICENCA-raea.txt"))).toBe(true);
  });

  it("o palco é só o 3D e fala só com a página da mesma origem", () => {
    const palco = readFileSync(noSite("visual3d/palco.js"), "utf8");
    expect(palco).toContain("e.origin === location.origin");
    expect(palco).not.toMatch(/pagina\?\.postMessage\([^)]*"\*"/);
    const html = readFileSync(noSite(`visual3d/cenas/${VISUAIS[0]!.slug}/index.html`), "utf8");
    expect(html).toContain('src="site.js"');
    expect(html).toContain('src="../../palco.js"');
    expect(html).not.toMatch(/https?:\/\//);
  });

  it("acha o visual pelo slug e não aceita slug torto", () => {
    expect(visualDoSlug("peixe-osseo")?.titulo).toBe("Peixe ósseo");
    for (const s of ["", "peixe", "../peixe-osseo", "Peixe-Osseo", "peixe-osseo/", "peixe osseo"]) expect(visualDoSlug(s)).toBeNull();
  });

  it("o endereço leva só o visual e, no máximo, uma parte que existe", () => {
    const v = visualDoSlug("peixe-osseo")!;
    expect(enderecoDoVisual(v)).toBe("/visual/peixe-osseo");
    expect(enderecoDoVisual(v, "bexiga")).toBe("/visual/peixe-osseo?parte=bexiga");
    expect(enderecoDoVisual(v, "nao-existe")).toBe("/visual/peixe-osseo");
    expect(enderecoDoVisual(v, "x&estudo=123")).toBe("/visual/peixe-osseo");
    expect(parteDoVisual(v, "bexiga")?.vista).toBe("dentro");
    expect(parteDoVisual(v, null)).toBeNull();
    expect(palcoDoVisual(v)).toBe("/visual3d/cenas/peixe-osseo/index.html");
    expect(capaDoVisual(v)).toBe("/visual3d/cenas/peixe-osseo/capa.png");
  });

  it("liga o módulo ao visual pelo assunto, com ou sem acento e maiúsculas", () => {
    expect(visualPara(["Anatomia dos PEIXES"])?.slug).toBe("peixe-osseo");
    expect(visualPara(["Como funciona a bexiga natatória"])?.slug).toBe("peixe-osseo");
    expect(visualDoModulo("Biologia marinha", modulo("Respiração", "Brânquias dos peixes ósseos"))?.slug).toBe("peixe-osseo");
    expect(visualDoModulo("Ictiologia básica", modulo("Circulação", "O coração de duas câmaras"))?.slug).toBe("peixe-osseo");
  });

  it("não inventa visual: palavra parecida ou assunto sem cena não ganha botão", () => {
    expect(visualPara([])).toBeNull();
    expect(visualPara(["Criptografia de chave pública"])).toBeNull();
    expect(visualPara(["O peixeiro e a feira", "Peixaria"])).toBeNull();
    expect(visualDoModulo("Arduino do zero", modulo("LED piscando", "Resistores"))).toBeNull();
  });

  it("o visor único está instalado e é genérico: desenha a descrição que receber, sem nenhuma cena embutida no site", () => {
    const pasta = `visual3d/cenas/${SLUG_DO_VISOR}`;
    for (const a of ["index.html", "site.js", "film.json"]) expect(existsSync(noSite(`${pasta}/${a}`)), `${pasta}/${a}`).toBe(true);
    const visor = JSON.parse(readFileSync(noSite(`${pasta}/film.json`), "utf8")) as { engine: string; film: { code: string } };
    expect(visor.engine).toMatch(/^\.\.\/\.\.\/motor\/whole-[a-f0-9]{8,40}\/$/);
    for (const a of ["start.js", "raea.js", "three-webgpu.js"]) expect(existsSync(noSite(`visual3d/motor/${visor.engine.split("/")[3]}/${a}`)), a).toBe(true);
    // ouve a descrição pela mensagem `cena` e conhece todas as formas do vocabulário
    expect(visor.film.code).toContain(".cena");
    for (const t of ["esfera", "caixa", "cilindro", "capsula", "anel", "torno", "placa", "tubo"]) expect(visor.film.code, t).toContain(`"${t}"`);
    // nunca é ficha do acervo (não tem partes próprias, não ganha botão por assunto)
    expect(visualDoSlug(SLUG_DO_VISOR)).toBeNull();
  });

  it("visual gerado: usa o visor, o endereço próprio (com a parte), e não tem capa; as formas não vão para a ficha", () => {
    const cena = { titulo: "Coração", resumo: "Gire.", vistas: [{ id: "fora", nome: "Por fora" }], partes: [{ id: "aorta", nome: "Aorta", texto: "t", vista: "fora", formas: [{ tipo: "esfera" }] }] };
    const v = visualDaCena(cena, "/visual/e/abc-chave");
    expect(v).toEqual({ slug: SLUG_DO_VISOR, titulo: "Coração", resumo: "Gire.", assuntos: [], endereco: "/visual/e/abc-chave", vistas: [{ id: "fora", nome: "Por fora" }], partes: [{ id: "aorta", nome: "Aorta", texto: "t", vista: "fora" }] });
    expect(palcoDoVisual(v)).toBe("/visual3d/cenas/visor/index.html");
    expect(capaDoVisual(v)).toBeNull();
    expect(enderecoDoVisual(v)).toBe("/visual/e/abc-chave");
    expect(enderecoDoVisual(v, "aorta")).toBe("/visual/e/abc-chave?parte=aorta");
    expect(enderecoDoVisual(v, "nao-existe")).toBe("/visual/e/abc-chave");
  });
});
