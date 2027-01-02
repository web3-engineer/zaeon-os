// @vitest-environment node
/** #947 PR 2: celular deitado e Foco — as regras que só valem numa tela baixa de toque (o jsdom não aplica media query,
 *  então conferimos que cada regra está no lugar certo do código) */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CSS_BARRA_FORUM_DEITADO } from "@/components/estudos/ForumEstudos";

const DEITADO = "[@media(max-height:500px)_and_(pointer:coarse)]";
const ler = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const linha = (src: string, trecho: string) => src.split("\n").find((l) => l.includes(trecho)) ?? "";

describe("#947 PR 2 · celular deitado", () => {
  it("a barra de cima da Zaeon desce de 64 para 44 px (e o logo encolhe)", () => {
    const nav = ler("components/main/navbar.tsx");
    expect(linha(nav, "h-[64px]")).toContain(`${DEITADO}:h-[44px]`);
    // a logo da barra é o desenho vetorial (sem o símbolo no O): deitado, ela desce de 14 para 12 px de altura
    expect(linha(nav, "aria-label=\"Zaeon\"")).toContain(`${DEITADO}:h-3`);
  });
  it("o laboratório começa logo abaixo da barra mais baixa (46 px; no Foco, 4 px)", () => {
    const lab = ler("app/research-lab/page.tsx");
    expect(lab).toContain('isFocusMode ? (deitado ? "pt-1" : "pt-[max(1rem,env(safe-area-inset-top))]") : celular ? (deitado ? "pt-[46px]" : "pt-[calc(68px+env(safe-area-inset-top))]")');
  });
  it("a lista: título e margens menores", () => {
    const sala = ler("components/estudo/SalaEstudos.tsx");
    expect(linha(sala, ">Estudos</h1>")).toContain(`${DEITADO}:text-[17px]`);
    expect(linha(sala, "max-w-[680px] px-5 py-8")).toContain(`${DEITADO}:py-3`);
  });
  it("a barra do fórum fica fina (44 px) e os botões descem para 32 px", () => {
    const forum = ler("components/estudos/ForumEstudos.tsx");
    expect(linha(forum, "<div data-barra-forum")).toContain(`${DEITADO}:min-h-[44px]`);
    expect(CSS_BARRA_FORUM_DEITADO).toContain("@media (max-height:500px) and (pointer:coarse)");
    expect(CSS_BARRA_FORUM_DEITADO).toContain("[data-barra-forum] button{min-height:32px");
    expect(forum).toContain("${CSS_BARRA_FORUM_DEITADO}");
  });
});

describe("#947 PR 2 · Foco no celular", () => {
  // #991 (achado 2): o 'Sair do foco' foi para o alto e some sozinho — o pé não guarda mais lugar para ele
  it("o pé fica só com a margem do aparelho (o 'Sair do foco' foi para o alto)", () => {
    const lab = ler("app/research-lab/page.tsx");
    // #991 PR 2 (achado 17): e o topo desce enquanto a pílula "Sair do foco" aparece
    expect(lab).toContain('focoNoCelular ? { ...recuoSidebar, paddingBottom: "env(safe-area-inset-bottom)", paddingTop: saidaVisivel ? (deitado ? 48 : 40) : 0');
  });
});

describe("#947 PR 2 · 'Pronto para começar' em pé", () => {
  it("o texto pede ao menos 18rem: sem espaço, o botão desce (antes espremia o nome em 8 linhas)", () => {
    const sala = ler("components/estudo/SalaEstudos.tsx");
    expect(linha(sala, "data-texto-topo")).toContain("basis-[18rem]");
  });
});
