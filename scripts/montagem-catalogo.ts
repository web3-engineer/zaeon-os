/**
 * scripts/montagem-catalogo — tira do pacote @wokwi/elements (MIT) o que o servidor precisa saber de cada peça do
 * catálogo da MONTAGEM: os pinos (nome e lugar) e o tamanho do desenho. O servidor não carrega o pacote (ele precisa de
 * um navegador); lê `lib/montagem/catalogo.gerado.json`. Rodar de novo quando a versão do pacote mudar:
 *   npx tsx scripts/montagem-catalogo.ts
 * As peças que entram são as de TAGS (lib/montagem/pecas.ts): catálogo fechado, escolhido à mão.
 */
import { writeFileSync } from "node:fs";
// @ts-expect-error o jsdom (só de teste) não traz tipos
import { JSDOM } from "jsdom";
import { TAGS } from "../lib/montagem/pecas";

const MM = 96 / 25.4;
const emPx = (v: string | null): number => { const n = parseFloat(v ?? ""); return !Number.isFinite(n) ? 0 : /mm\s*$/.test(v!) ? n * MM : n; };

async function main() {
  const dom = new JSDOM("<!doctype html><body></body>", { pretendToBeVisual: true });
  const g = globalThis as Record<string, unknown>, w = dom.window as unknown as Record<string, unknown>;
  for (const k of ["window", "document", "HTMLElement", "customElements", "Node", "Element", "CSSStyleSheet", "ShadowRoot", "Document", "MutationObserver", "requestAnimationFrame", "cancelAnimationFrame", "SVGElement", "Event", "CustomEvent", "getComputedStyle"]) Object.defineProperty(g, k, { value: w[k], configurable: true, writable: true });
  // o que o jsdom não tem e as telas (OLED, TFT) pedem só para existir: aqui ninguém desenha, só se leem pinos e medidas
  g.ImageData ??= class { data: Uint8ClampedArray; constructor(public width: number, public height: number) { this.data = new Uint8ClampedArray(width * height * 4); } };
  (w.HTMLCanvasElement as { prototype: { getContext: unknown } }).prototype.getContext = () => null;
  require("@wokwi/elements");
  const versao = (require("@wokwi/elements/package.json") as { version: string }).version;
  const pecas: Record<string, { largura: number; altura: number; pinos: { nome: string; x: number; y: number }[] }> = {};
  for (const [tipo, tag] of Object.entries(TAGS)) {
    const el = dom.window.document.createElement(tag) as HTMLElement & { pinInfo?: { name: string; x: number; y: number }[]; updateComplete?: Promise<unknown> };
    dom.window.document.body.appendChild(el);
    await el.updateComplete;
    // o tamanho é só um palpite para a primeira arrumação (o navegador mede de verdade): o maior desenho da peça
    let largura = 0, altura = 0;
    for (const svg of Array.from(el.shadowRoot?.querySelectorAll("svg") ?? [])) {
      const vb = (svg.getAttribute("viewBox") ?? "").split(/[\s,]+/).map(Number);
      const l = emPx(svg.getAttribute("width")) || vb[2] || 0, a = emPx(svg.getAttribute("height")) || vb[3] || 0;
      if (l * a > largura * altura) { largura = l; altura = a; }
    }
    const pinos = (el.pinInfo ?? []).map((p) => ({ nome: p.name, x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 }));
    if (!pinos.length || !largura || !altura) throw new Error(`${tipo} (${tag}): sem pinos ou sem tamanho (${largura} × ${altura}, ${pinos.length} pinos)`);
    pecas[tipo] = { largura: Math.round(largura * 10) / 10, altura: Math.round(altura * 10) / 10, pinos };
    el.remove();
  }
  writeFileSync("lib/montagem/catalogo.gerado.json", JSON.stringify({ pacote: "@wokwi/elements", versao, pecas }, null, 1) + "\n");
  console.log(`OK: ${Object.keys(pecas).length} peças de @wokwi/elements ${versao}`);
  for (const [t, p] of Object.entries(pecas)) console.log(` ${t.padEnd(14)} ${String(p.largura).padStart(6)} × ${String(p.altura).padEnd(6)} ${p.pinos.map((x) => x.nome).join(" ").slice(0, 150)}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
