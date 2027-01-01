/**
 * MARCAR UMA IMAGEM (PURO): pontos numerados, setas e caixas sobre qualquer imagem, cada marca com um rótulo, para
 * explicar uma figura. As posições ficam em fração da imagem (0 a 1), então a marcação vale em qualquer tamanho.
 * Sai um SVG com a imagem embutida e as marcas por cima, e a legenda em texto. Nada é reconhecido na imagem: quem põe
 * a marca e escreve o rótulo é a pessoa.
 */
export type Tipo = "ponto" | "seta" | "caixa";
export type Marca = { id: number; tipo: Tipo; x: number; y: number; /** fim da seta ou canto oposto da caixa */ x2?: number; y2?: number; rotulo: string };
export const MAX_MARCAS = 40, MAX_ROTULO = 120, MAX_IMAGEM = 8_000_000;
export const NOME_DO_TIPO: Record<Tipo, string> = { ponto: "Ponto", seta: "Seta", caixa: "Caixa" };
const f = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);
export const limparRotulo = (v: unknown): string => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, MAX_ROTULO) : "");
/** só imagem de mapa de pontos embutida; SVG e endereço de fora não entram */
export const imagemAceita = (url: unknown): url is string => typeof url === "string" && url.length <= MAX_IMAGEM * 1.4 && /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(url);
/** o que está guardado ou veio de fora nunca é confiado */
export function lerMarcas(v: unknown): Marca[] {
  if (!Array.isArray(v)) return [];
  const out: Marca[] = [];
  for (const x of v.slice(0, MAX_MARCAS * 3)) {
    if (!x || typeof x !== "object") continue; const o = x as Record<string, unknown>, tipo = o.tipo;
    if (tipo !== "ponto" && tipo !== "seta" && tipo !== "caixa") continue;
    out.push({ id: out.length + 1, tipo, x: f(o.x), y: f(o.y), ...(tipo === "ponto" ? {} : { x2: f(o.x2), y2: f(o.y2) }), rotulo: limparRotulo(o.rotulo) });
    if (out.length >= MAX_MARCAS) break;
  }
  return out;
}
const renumerar = (ms: readonly Marca[]): Marca[] => ms.map((m, i) => ({ ...m, id: i + 1 }));
export function porMarca(ms: readonly Marca[], nova: Omit<Marca, "id" | "rotulo"> & { rotulo?: string }): Marca[] {
  if (ms.length >= MAX_MARCAS) return [...ms];
  const dois = nova.tipo !== "ponto";
  if (dois && Math.hypot(f(nova.x2) - f(nova.x), f(nova.y2) - f(nova.y)) < 0.01) return [...ms]; // dois cliques no mesmo lugar não fazem seta nem caixa
  return renumerar([...ms, { id: 0, tipo: nova.tipo, x: f(nova.x), y: f(nova.y), ...(dois ? { x2: f(nova.x2), y2: f(nova.y2) } : {}), rotulo: limparRotulo(nova.rotulo) }]);
}
export const tirarMarca = (ms: readonly Marca[], id: number): Marca[] => renumerar(ms.filter((m) => m.id !== id));
export const rotular = (ms: readonly Marca[], id: number, rotulo: string): Marca[] => ms.map((m) => (m.id === id ? { ...m, rotulo: limparRotulo(rotulo) } : m));
/** onde fica o número da marca (o ponto, o começo da seta, o canto de cima à esquerda da caixa) */
export const ancora = (m: Marca): { x: number; y: number } => (m.tipo === "caixa" ? { x: Math.min(m.x, m.x2 ?? m.x), y: Math.min(m.y, m.y2 ?? m.y) } : { x: m.x, y: m.y });
export function legenda(ms: readonly Marca[]): string { return ms.map((m) => `${m.id}. ${m.rotulo || "(sem rótulo)"}`).join("\n"); }
export function resumoDasMarcas(ms: readonly Marca[]): string {
  if (!ms.length) return "Nenhuma marca ainda. Toque na imagem para pôr a primeira.";
  const sem = ms.filter((m) => !m.rotulo).length;
  return `${ms.length} ${ms.length === 1 ? "marca" : "marcas"}${sem ? `, ${sem} sem rótulo` : ""}${ms.length >= MAX_MARCAS ? `; chegou ao teto de ${MAX_MARCAS}` : ""}.`;
}
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const n = (v: number) => String(Math.round(v * 10) / 10);
/** as marcas como elementos SVG, num quadro de `l` por `a` */
export function marcasEmSvg(ms: readonly Marca[], l: number, a: number): string {
  const r = Math.max(9, Math.round(Math.min(l, a) * 0.022)), t = Math.max(2, Math.round(r / 4)), cor = "#e11d48";
  const partes: string[] = [];
  for (const m of ms) {
    const x = m.x * l, y = m.y * a, x2 = (m.x2 ?? m.x) * l, y2 = (m.y2 ?? m.y) * a, p = ancora(m);
    if (m.tipo === "seta") {
      const ang = Math.atan2(y2 - y, x2 - x), c = r * 1.4, asa = (d: number) => `${n(x2 - c * Math.cos(ang + d))},${n(y2 - c * Math.sin(ang + d))}`;
      partes.push(`<line x1="${n(x)}" y1="${n(y)}" x2="${n(x2)}" y2="${n(y2)}" stroke="#fff" stroke-width="${t + 3}" stroke-linecap="round"/><line x1="${n(x)}" y1="${n(y)}" x2="${n(x2)}" y2="${n(y2)}" stroke="${cor}" stroke-width="${t}" stroke-linecap="round"/><polygon points="${n(x2)},${n(y2)} ${asa(0.45)} ${asa(-0.45)}" fill="${cor}" stroke="#fff" stroke-width="1.5"/>`);
    } else if (m.tipo === "caixa") {
      partes.push(`<rect x="${n(Math.min(x, x2))}" y="${n(Math.min(y, y2))}" width="${n(Math.abs(x2 - x))}" height="${n(Math.abs(y2 - y))}" fill="none" stroke="#fff" stroke-width="${t + 3}"/><rect x="${n(Math.min(x, x2))}" y="${n(Math.min(y, y2))}" width="${n(Math.abs(x2 - x))}" height="${n(Math.abs(y2 - y))}" fill="none" stroke="${cor}" stroke-width="${t}"/>`);
    }
    partes.push(`<g><title>${esc(`${m.id}. ${m.rotulo || "(sem rótulo)"}`)}</title><circle cx="${n(p.x * l)}" cy="${n(p.y * a)}" r="${r}" fill="${cor}" stroke="#fff" stroke-width="2"/><text x="${n(p.x * l)}" y="${n(p.y * a)}" text-anchor="middle" dominant-baseline="central" font-family="sans-serif" font-weight="700" font-size="${Math.round(r * 1.15)}" fill="#fff">${m.id}</text></g>`);
  }
  return partes.join("");
}
/** o arquivo final: a imagem embutida, as marcas por cima e a legenda embaixo */
export function figuraMarcada(imagem: string, l: number, a: number, ms: readonly Marca[], titulo = ""): string {
  if (!imagemAceita(imagem) || !(l > 0) || !(a > 0)) return "";
  const L = Math.round(l), A = Math.round(a), fonte = Math.max(13, Math.round(L / 55)), linha = Math.round(fonte * 1.5), linhas = ms.map((m) => `${m.id}. ${m.rotulo || "(sem rótulo)"}`), pe = linhas.length ? linha * (linhas.length + 1) : 0, tit = limparRotulo(titulo);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L} ${A + pe}" width="${L}" height="${A + pe}" role="img"><title>${esc(tit || "Figura marcada")}</title><rect width="${L}" height="${A + pe}" fill="#fff"/><image href="${imagem}" width="${L}" height="${A}"/>${marcasEmSvg(ms, L, A)}${linhas.map((t, i) => `<text x="${fonte}" y="${A + linha * (i + 1)}" font-family="sans-serif" font-size="${fonte}" fill="#111">${esc(t)}</text>`).join("")}</svg>`;
}
