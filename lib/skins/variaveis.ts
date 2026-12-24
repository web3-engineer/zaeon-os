/**
 * lib/skins/variaveis.ts — os VALORES das variáveis CSS de cada skin (`--sk-cyan-500: 6 182 212` …).
 * Usado pelo plugin do tailwind.config.ts (que declara tudo no CSS) e pelos testes. Não entra no bundle do app.
 */
import colors from "tailwindcss/colors";
import { FAMILIAS, SKINS, SKINS_ID, TONS, type SkinId } from "./paletas";

/** os fundos escuros escritos à mão no shell do laboratório, no visual original */
export const FUNDOS_ORIGINAIS = { fundo: [3, 0, 20], vidro: [22, 22, 34], popover: [11, 16, 32], gaveta: [14, 14, 24] } as const;
/** quanto do tom 950 da skin entra nos fundos escuros */
export const TOM_NO_FUNDO = 0.35;

type RGB = readonly [number, number, number];

export function hexParaRgb(hex: string): RGB {
  const h = hex.replace("#", "");
  const c = h.length === 3 ? h.split("").map((x) => x + x).join("") : h;
  return [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16)];
}
const tripla = (c: RGB) => `${c[0]} ${c[1]} ${c[2]}`;
const misturar = (a: RGB, b: RGB, t: number): RGB => [0, 1, 2].map((i) => Math.round(a[i]! + (b[i]! - a[i]!) * t)) as unknown as RGB;

const paleta = (nome: string) => (colors as unknown as Record<string, Record<string, string>>)[nome]!;

/** todas as variáveis de uma skin: 3 famílias × 11 tons + 3 fundos escuros */
export function variaveisDaSkin(id: SkinId): Record<string, string> {
  const skin = SKINS[id];
  const v: Record<string, string> = {};
  for (const fam of FAMILIAS) {
    const p = paleta(skin.troca[fam]);
    for (const tom of TONS) v[`--sk-${fam}-${tom}`] = tripla(hexParaRgb(p[tom]!));
  }
  const tinta = hexParaRgb(paleta(skin.troca.cyan)["950"]!);
  for (const [nome, base] of Object.entries(FUNDOS_ORIGINAIS)) {
    v[`--sk-${nome}`] = tripla(id === "original" ? base : misturar(base, tinta, TOM_NO_FUNDO));
  }
  return v;
}

/** o bloco de CSS base: `:root` com o original e `[data-skin="x"]` com cada skin */
export function cssBaseDasSkins(): Record<string, Record<string, string>> {
  const css: Record<string, Record<string, string>> = { ":root": variaveisDaSkin("original") };
  for (const id of SKINS_ID) if (id !== "original") css[`[data-skin="${id}"]`] = variaveisDaSkin(id);
  return css;
}

/**
 * A SALA DE ESTUDO tem paleta própria (components/estudo/estilo: papel, traço, tinta…, em variáveis `--z-*`). Cada skin
 * vira também essa paleta, no escuro e no claro. O original não declara nada: fica o azul de sempre.
 * `tom` = o traço no escuro (as skins perto do âmbar, do verde ou do coral usam um mais claro, para não confundir com
 * "escolhido", "feito" e "errado"); `fases` = as 4 cores do anel, sempre bem diferentes entre si, com o objetivo em âmbar.
 */
type SalaDaSkin = { tom: string; fases: [string, string, string, string] };
const SALA: Record<Exclude<SkinId, "original">, SalaDaSkin> = {
  cyber: { tom: "300", fases: ["cyan-300", "emerald-400", "blue-400", "amber-300"] },
  med: { tom: "200", fases: ["rose-300", "fuchsia-500", "violet-400", "amber-300"] },
  bio: { tom: "200", fases: ["emerald-300", "cyan-400", "lime-400", "amber-300"] },
  quantic: { tom: "300", fases: ["blue-300", "violet-400", "cyan-400", "amber-300"] },
  humanities: { tom: "100", fases: ["amber-100", "orange-400", "rose-400", "amber-400"] },
  lounge: { tom: "300", fases: ["violet-300", "fuchsia-500", "sky-400", "amber-300"] },
};
const hex = (c: RGB) => `#${c.map((x) => x.toString(16).padStart(2, "0")).join("")}`;
const vidro = (c: RGB, a: number) => `rgba(${c.join(", ")}, ${a})`;

export function variaveisDaSala(id: Exclude<SkinId, "original">): { escuro: Record<string, string>; claro: Record<string, string> } {
  const { tom, fases } = SALA[id], p = paleta(SKINS[id].troca.cyan), f = paleta(SKINS[id].troca.blue);
  const c = (pal: Record<string, string>, t: string) => hexParaRgb(pal[t]!);
  const folha = misturar(c(f, "950"), [16, 20, 36], 0.25), traco = c(p, tom), tinta = c(p, "50");
  const forte = c(p, "800"), escura = misturar(c(p, "950"), [11, 20, 40], 0.4);
  const doAnel = Object.fromEntries(fases.map((x, i) => { const [nome, t] = x.split("-"); return [`--z-fase-${i + 1}`, paleta(nome!)[t!]!]; }));
  return {
    escuro: {
      "--z-fundo": hex(misturar(folha, [0, 0, 0], 0.28)), "--z-folha": hex(folha), "--z-realce": hex(misturar(folha, c(f, "700"), 0.45)),
      "--z-traco": hex(traco), "--z-fio": vidro(traco, 0.32), "--z-linha": vidro(traco, 0.14), "--z-grade": vidro(traco, 0.045),
      "--z-tinta": hex(tinta), "--z-suave": vidro(tinta, 0.68), "--z-apagado": vidro(tinta, 0.6), ...doAnel,
    },
    claro: {
      "--z-fundo": hex(c(p, "50")), "--z-folha": "#ffffff", "--z-realce": hex(c(p, "100")),
      "--z-traco": hex(forte), "--z-fio": vidro(forte, 0.28), "--z-linha": vidro(forte, 0.14), "--z-grade": vidro(forte, 0.06),
      "--z-tinta": hex(escura), "--z-suave": vidro(escura, 0.78), "--z-apagado": vidro(escura, 0.68), ...doAnel,
    },
  };
}

/** as regras da sala: valem dentro de `.z-tema`; a do claro pesa mais que a do claro original (app/globals.css) */
export function cssDaSala(): Record<string, Record<string, string>> {
  const css: Record<string, Record<string, string>> = {};
  for (const id of SKINS_ID) {
    if (id === "original") continue;
    const v = variaveisDaSala(id), s = `[data-skin="${id}"]`;
    css[`${s} .z-tema`] = v.escuro;
    css[`html:not(.dark)${s} .z-tema, html:not(.dark) ${s} .z-tema`] = v.claro;
  }
  return css;
}

/** as cores do tema do Tailwind que passam a ler as variáveis */
export function coresDoTailwind(): Record<string, string | Record<string, string>> {
  const cores: Record<string, string | Record<string, string>> = {};
  for (const fam of FAMILIAS) {
    cores[fam] = Object.fromEntries(TONS.map((tom) => [tom, `rgb(var(--sk-${fam}-${tom}) / <alpha-value>)`]));
  }
  for (const nome of Object.keys(FUNDOS_ORIGINAIS)) cores[`sk${nome}`] = `rgb(var(--sk-${nome}) / <alpha-value>)`;
  return cores;
}
