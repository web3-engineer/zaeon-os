// @vitest-environment node
/** #947 PR 2: o board (prancheta "Ver como board") e o fórum seguem o tema claro; o escuro fica igual */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { AZUL, COR, COR_ESCURO, CSS_BARRA_BOARD, ZB, alfa } from "./estiloCards";

const ler = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const globais = ler("app/globals.css");
const claro = (v: string) => globais.match(new RegExp(`${v}:\\s*([^;]+);`))?.[1]?.trim() ?? "";
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = (c: number[]) => c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
const contraste = (a: string, b: string) => { const [x, y] = [lum(rgb(a)), lum(rgb(b))].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const ARQS = ["ForumEstudos", "BoardEstudos", "ConversaDoBoard", "SeletorBoards", "ConvitesBoard"].map((n) => `components/estudos/${n}.tsx`);

describe("#947 PR 2 · tema claro do board e do fórum", () => {
  it("as cores dos tipos e da prancheta leem o tema, com o escuro de sempre de reserva", () => {
    for (const [k, v] of Object.entries(COR_ESCURO)) expect(COR[k as keyof typeof COR]).toBe(`var(--zc-${k}, ${v})`);
    expect(AZUL).toBe("var(--zb-azul, #051c32)");
    for (const v of Object.values(ZB)) expect(v).toMatch(/^var\(--zb-[a-z-]+, .+\)$/);
    expect(alfa("#7fe0ff", 27)).toBe("color-mix(in srgb, #7fe0ff 27%, transparent)");
    expect(CSS_BARRA_BOARD).toContain("var(--zb-tool-texto,#dff7ff)");
  });

  it("no claro, o rótulo de cada tipo de card lê bem no card branco (≥ 4,5:1)", () => {
    for (const k of Object.keys(COR_ESCURO)) {
      const c = claro(`--zc-${k}`);
      expect(c, k).toMatch(/^#[0-9a-f]{6}$/i);
      expect(contraste(c, "#ffffff"), k).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("a prancheta e o fórum ligam o tema (.z-tema)", () => {
    expect(ler("components/estudos/BoardEstudos.tsx")).toContain('data-board-raiz className="z-tema ');
    expect(ler("components/estudos/ForumEstudos.tsx")).toContain('data-forum className="z-tema ');
  });

  it("nenhuma classe de cor escura ficou sem a versão clara (toda cor de hoje vem com dark:)", () => {
    const escuras = /(?<![:\w-])(?:hover:)?(?:bg-\[#0[0-9a-f]{5}\]|bg-\[#211e1a\]|text-sky-(?:50|100|200)|border-sky-300|bg-black\/20|bg-cyan-700\/40)(?=[\s"'`/}])/i;
    for (const f of ARQS) {
      const soltas = ler(f).split("\n").filter((l) => escuras.test(l.replace(/dark:[^\s"'`}]+/g, "")));
      expect(soltas, f).toEqual([]);
    }
  });

  it("sem '#rrggbb' + transparência colado (não funciona com variável): usa alfa()", () => {
    for (const f of ARQS) expect(ler(f), f).not.toMatch(/\$\{COR\[[^\]]+\]\}(\$\{|[0-9a-f]{2})/);
  });
});
