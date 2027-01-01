/**
 * FLUXOGRAMA MERMAID → ARQUIVO DO DRAW.IO (PURO): lê o subconjunto de fluxograma que a skill de diagrama escreve
 * (nós com as formas comuns, setas com e sem rótulo, cadeias A --> B --> C, `&`) e monta o XML do draw.io
 * (mxGraphModel) com os nós já posicionados em camadas, para a pessoa abrir e editar lá.
 * Só fluxograma: sequência, classe, estado e ER não são convertidos. `subgraph` vira nós soltos (o agrupamento se
 * perde) e estilos (`classDef`, `style`) são ignorados. Os rótulos saem como texto puro (`html=0`).
 */
export const MAX_NOS = 200;
export type No = { id: string; texto: string; forma: "ret" | "redondo" | "losango" | "circulo" | "estadio" | "cilindro" | "hexagono" | "paralelogramo" | "subrotina" };
export type Aresta = { de: string; para: string; rotulo: string; ponta: boolean; tracejada: boolean; grossa: boolean };
export type Fluxo = { direcao: "TD" | "LR" | "BT" | "RL"; nos: No[]; arestas: Aresta[] };
export type Convertido = { ok: true; xml: string; nos: number; arestas: number } | { ok: false; erro: string };

const FORMAS: [RegExp, No["forma"]][] = [[/^\(\[([\s\S]+?)\]\)/, "estadio"], [/^\[\[([\s\S]+?)\]\]/, "subrotina"], [/^\[\(([\s\S]+?)\)\]/, "cilindro"], [/^\(\(([\s\S]+?)\)\)/, "circulo"], [/^\{\{([\s\S]+?)\}\}/, "hexagono"], [/^\[\/([\s\S]+?)\/\]/, "paralelogramo"], [/^\[([\s\S]+?)\]/, "ret"], [/^\(([\s\S]+?)\)/, "redondo"], [/^\{([\s\S]+?)\}/, "losango"], [/^>([\s\S]+?)\]/, "ret"]];
const SETA = /^\s*(<?-{2,}>|-{3,}|<?-\.+->|-\.+-|<?={2,}>|={3,}|--[ox])\s*(?:\|([^|]*)\|)?/, SETA_COM_TEXTO = /^\s*(--|-\.|==)\s+(.+?)\s+(-{2,}>|\.+->|={2,}>|-{3,}|\.+-|={3,})/;
const ID = /^\s*([A-Za-z0-9_À-ú]+)/, limpa = (t: string) => t.trim().replace(/^"([\s\S]*)"$/, "$1").replace(/<br\s*\/?>/gi, "\n").trim().slice(0, 300);
export function lerFluxograma(codigo: string): Fluxo | { erro: string } {
  const linhas = String(codigo ?? "").replace(/\r\n?/g, "\n").split("\n").map((l) => l.replace(/%%.*$/, "").trim()).filter(Boolean), ab = linhas[0]?.match(/^(?:flowchart|graph)\s+(TD|TB|BT|LR|RL)\b/);
  if (!ab) return { erro: "só fluxograma é convertido" };
  const nos = new Map<string, No>(), arestas: Aresta[] = [];
  const no = (id: string, texto?: string, forma?: No["forma"]) => { const n = nos.get(id); if (!n) nos.set(id, { id, texto: texto ?? id, forma: forma ?? "ret" }); else if (texto !== undefined) { n.texto = texto; n.forma = forma!; } };
  const grupo = (s: string): { ids: string[]; resto: string } | null => { const ids: string[] = []; let r = s; for (;;) { const m = r.match(ID); if (!m) return ids.length ? { ids, resto: r } : null; r = r.slice(m[0].length); let texto: string | undefined, forma: No["forma"] | undefined; for (const [re, f] of FORMAS) { const k = r.match(re); if (k) { texto = limpa(k[1]); forma = f; r = r.slice(k[0].length); break; } } no(m[1], texto, forma); ids.push(m[1]); const e = r.match(/^\s*&/); if (!e) return { ids, resto: r }; r = r.slice(e[0].length); } };
  for (const linha of linhas.slice(1)) for (const parte of linha.split(";")) {
    const p = parte.trim(); if (!p || /^(subgraph|end|classDef|class|style|linkStyle|click|direction)\b/.test(p)) continue;
    let g = grupo(p); if (!g) continue;
    for (;;) {
      let m = g.resto.match(SETA), seta = "", rotulo = ""; if (m) { seta = m[1]; rotulo = m[2] ?? ""; } else { m = g.resto.match(SETA_COM_TEXTO); if (!m) break; seta = m[1] + m[3]; rotulo = m[2]; }
      const prox = grupo(g.resto.slice(m[0].length)); if (!prox) break;
      for (const de of g.ids) for (const para of prox.ids) arestas.push({ de, para, rotulo: limpa(rotulo), ponta: seta.includes(">"), tracejada: seta.includes("."), grossa: seta.includes("=") });
      g = prox;
    }
    if (nos.size > MAX_NOS) return { erro: "diagrama grande demais para converter" };
  }
  if (!nos.size) return { erro: "não achei nenhum nó no fluxograma" };
  return { direcao: ab[1] === "TB" ? "TD" : (ab[1] as Fluxo["direcao"]), nos: [...nos.values()], arestas };
}
/** Camada de cada nó: o caminho mais longo desde quem não tem entrada (ciclos param de empurrar depois de n voltas). */
export function camadas(f: Fluxo): Map<string, number> {
  const c = new Map(f.nos.map((n) => [n.id, 0]));
  for (let volta = 0; volta < f.nos.length; volta++) { let mudou = false; for (const a of f.arestas) if (a.de !== a.para && c.get(a.para)! < c.get(a.de)! + 1 && c.get(a.de)! + 1 < f.nos.length) { c.set(a.para, c.get(a.de)! + 1); mudou = true; } if (!mudou) break; }
  return c;
}
const x = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/\n/g, "&#10;");
const ESTILO: Record<No["forma"], string> = { ret: "rounded=0;", redondo: "rounded=1;", losango: "rhombus;", circulo: "ellipse;aspect=fixed;", estadio: "rounded=1;arcSize=50;", cilindro: "shape=cylinder3;boundedLbl=1;size=10;", hexagono: "shape=hexagon;perimeter=hexagonPerimeter2;size=0.2;", paralelogramo: "shape=parallelogram;perimeter=parallelogramPerimeter;size=0.15;", subrotina: "shape=process;size=0.08;" };
export function fluxogramaParaDrawio(codigo: string, titulo = ""): Convertido {
  const f = lerFluxograma(codigo); if ("erro" in f) return { ok: false, erro: f.erro };
  const c = camadas(f), max = Math.max(...c.values()), porCamada = new Map<number, number>(), num = new Map(f.nos.map((n, i) => [n.id, `n${i + 1}`])), deitado = f.direcao === "LR" || f.direcao === "RL", inverte = f.direcao === "BT" || f.direcao === "RL";
  const celulas = f.nos.map((n) => {
    const cam = inverte ? max - c.get(n.id)! : c.get(n.id)!, ordem = porCamada.get(cam) ?? 0; porCamada.set(cam, ordem + 1);
    const w = n.forma === "circulo" ? 80 : 150, h = n.forma === "circulo" ? 80 : n.forma === "losango" ? 80 : 56, px = 40 + (deitado ? cam * 220 : ordem * 190) + (150 - w) / 2, py = 40 + (deitado ? ordem * 110 : cam * 130);
    return `<mxCell id="${num.get(n.id)}" value="${x(n.texto)}" style="${ESTILO[n.forma]}whiteSpace=wrap;html=0;" vertex="1" parent="1"><mxGeometry x="${px}" y="${py}" width="${w}" height="${h}" as="geometry"/></mxCell>`;
  });
  const setas = f.arestas.map((a, i) => `<mxCell id="e${i + 1}" value="${x(a.rotulo)}" style="edgeStyle=orthogonalEdgeStyle;rounded=0;html=0;endArrow=${a.ponta ? "classic" : "none"};${a.tracejada ? "dashed=1;" : ""}${a.grossa ? "strokeWidth=3;" : ""}" edge="1" parent="1" source="${num.get(a.de)}" target="${num.get(a.para)}"><mxGeometry relative="1" as="geometry"/></mxCell>`);
  const nome = x(titulo.replace(/\s+/g, " ").trim().slice(0, 80) || "Diagrama");
  return { ok: true, nos: f.nos.length, arestas: f.arestas.length, xml: `<?xml version="1.0" encoding="UTF-8"?>\n<mxfile host="Zaeon"><diagram id="d1" name="${nome}"><mxGraphModel dx="800" dy="600" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="850" pageHeight="1100" math="0" shadow="0"><root><mxCell id="0"/><mxCell id="1" parent="0"/>${celulas.join("")}${setas.join("")}</root></mxGraphModel></diagram></mxfile>\n` };
}
