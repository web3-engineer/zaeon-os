// @vitest-environment node
/** #947 PR 2: a Sala segue o tema claro. A paleta `C` lê variáveis que só mudam dentro de `.z-tema` com o app no
 *  claro; no escuro (ou fora da sala) vale a reserva, que é o escuro de sempre. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { C, ESCURO } from "./estilo";

const ler = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const globais = ler("app/globals.css");
const bloco = globais.slice(globais.indexOf("html:not(.dark) .z-tema {"));
const claro = (v: string) => bloco.match(new RegExp(`${v}:\\s*([^;]+);`))?.[1]?.trim() ?? "";

// contraste WCAG (cor opaca ou rgba sobre um fundo)
const rgb = (c: string, fundo = [255, 255, 255]): number[] => {
  if (c.startsWith("#")) return [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const [r, g, b, a] = c.match(/[\d.]+/g)!.map(Number);
  return [r, g, b].map((x, i) => Math.round(x * a + fundo[i] * (1 - a)));
};
const lum = (c: number[]) => c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
const contraste = (a: number[], b: number[]) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

describe("#947 PR 2 · tema claro da Sala", () => {
  it("cada cor da paleta é a variável do tema com a do escuro de reserva (o escuro fica igual)", () => {
    for (const k of Object.keys(ESCURO) as (keyof typeof ESCURO)[]) {
      expect(C[k]).toMatch(/^var\(--z-[a-z-]+, /);
      expect(C[k].endsWith(`, ${ESCURO[k]})`)).toBe(true);
    }
    expect(ESCURO.fundo).toBe("#0a2540");
    expect(ESCURO.ambar).toBe("#ffd36b");
    expect(C.sobre).toBe("#0a2540");
  });

  it("o claro só vale dentro da sala (.z-tema) e com o app no claro (o <html> sem .dark)", () => {
    expect(globais).toContain("html:not(.dark) .z-tema {");
    for (const v of ["--z-fundo", "--z-folha", "--z-tinta", "--z-suave", "--z-apagado", "--z-traco", "--z-ambar", "--z-ambar-texto", "--z-verde", "--z-coral", "--z-fio", "--z-linha", "--z-grade", "--z-realce", "--z-sobra", "--z-sobre-coral"]) {
      expect(claro(v), v).not.toBe("");
    }
  });

  it("no claro, todo texto passa de 4,5:1 no papel e no fundo (WCAG 1.4.3)", () => {
    for (const fundo of [rgb(claro("--z-folha")), rgb(claro("--z-fundo"))]) {
      for (const v of ["--z-tinta", "--z-suave", "--z-apagado", "--z-traco", "--z-ambar-texto", "--z-verde", "--z-coral"]) {
        expect(contraste(rgb(claro(v), fundo), fundo), v).toBeGreaterThanOrEqual(4.5);
      }
    }
    // os botões: texto escuro no âmbar, branco no coral (claro) e escuro no coral (escuro)
    expect(contraste(rgb(C.sobre), rgb(claro("--z-ambar")))).toBeGreaterThanOrEqual(4.5);
    expect(contraste(rgb(claro("--z-sobre-coral")), rgb(claro("--z-coral")))).toBeGreaterThanOrEqual(4.5);
    expect(contraste(rgb(ESCURO.sobreCoral), rgb(ESCURO.coral))).toBeGreaterThanOrEqual(4.5);
  });

  it("as telas da sala ligam o tema, e as janelinhas do chat não forçam mais o escuro", () => {
    expect(ler("components/estudo/SalaEstudo.tsx")).toContain('className="z-sala z-tema ');
    expect(ler("components/estudo/SalaEstudos.tsx")).toContain('className="z-rolagem z-tema ');
    expect(ler("components/estudo/JanelasDeChat.tsx")).not.toContain('className="dark"');
  });

  it("sem cor escura fixa onde o claro precisa trocar (texto branco, fundo azul do escolhido)", () => {
    expect(ler("components/estudo/Compartilhar.tsx")).not.toContain('"#1d5a86"');
    expect(ler("components/estudo/SalaEstudo.tsx")).not.toContain('"rgba(255,255,255,.7)"');
    expect(ler("components/estudo/Visor.tsx")).not.toContain("rgba(10,37,64,.55)");
    expect(ler("components/estudo/mapa/MapaDoEstudo.tsx")).not.toContain("rgba(10,37,64,.94)");
  });
});
