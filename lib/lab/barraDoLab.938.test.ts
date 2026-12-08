/**
 * #938 · A barra lateral do Laboratório (app/research-lab/page.tsx) é grande demais para renderizar num teste — aqui
 * conferimos no código-fonte que ela usa as regras de lib/lab/ramosDaBarra (testadas à parte) e que não voltou a
 * deixar os grupos encolherem nem a caixinha (title) do navegador.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const page = readFileSync(path.resolve(__dirname, "../../app/research-lab/page.tsx"), "utf8").replace(/\r\n/g, "\n");
const nav = page.slice(page.indexOf("<motion.nav\n          ref={navRef}"), page.indexOf("</motion.nav>"));

describe("#938 · barra lateral do Laboratório", () => {
  it("as listas abrem pelas regras de ramosAbertos (uma por vez)", () => {
    expect(page).toContain("const ramos = ramosAbertos(");
    expect(nav).toContain("<Ramo aberto={ramos.aura}>");
    expect(nav).toContain("<Ramo aberto={ramos.sala}>");
  });

  it("os grupos não encolhem (no #936 encolhiam e um ficava por cima do outro)", () => {
    for (const g of ['"aura"', '"sala"']) {
      const linha = nav.split("\n").find((l) => l.includes(`{...handlersChat(`) && l.includes(g));
      expect(linha, g).toBeTruthy();
      expect(linha).toContain("shrink-0");
      expect(linha).not.toContain("min-h-0");
    }
  });

  it("a altura da lista vem do espaço que sobra (--ramo-max), medido na barra", () => {
    expect(page).toContain("useAlturaDoRamo(listaDaBarra");
    expect(nav).toContain("ref={listaDaBarra}");
    expect(page).toMatch(/const RAMO_ATIVO = "[^"]*max-h-\[var\(--ramo-max/);
  });

  it("sair do grupo espera antes de fechar (rolar a lista não a fecha)", () => {
    expect(page).toContain("onMouseLeave: (e: React.MouseEvent) => { if (!ref.current?.contains(e.relatedTarget as Node | null)) fecharGrupoDepois(g); }");
  });

  it("sem a caixinha (title) do navegador nos botões da barra", () => {
    expect(nav).not.toMatch(/\btitle=\{/);
  });
});
