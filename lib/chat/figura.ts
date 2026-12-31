/**
 * FIGURA DE PUBLICAÇÃO (PURO): barras de erro, intervalo de confiança e a figura em SVG de tamanho de impressão.
 *   • `intervalo`: de uma amostra, a média, o desvio padrão, o erro padrão e o intervalo de 95% (t de Student);
 *   • `errosDasBarras`: o erro de cada barra do bloco ```grafico (campo `erro`, ou `min`/`max`, ou `valores` com a amostra);
 *   • `figuraSvg`: a figura sozinha, em milímetros, com eixo, barras, hastes de erro e legenda. Vetor: imprime em
 *     qualquer resolução; o PNG de 300 pontos por polegada sai dela (pxDaFigura dá o tamanho).
 */
import { pontosValidos, type Grafico } from "@/lib/agent/grafico";

const T95 = [12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179, 2.16, 2.145, 2.131, 2.12, 2.11, 2.101, 2.093, 2.086, 2.08, 2.074, 2.069, 2.064, 2.06, 2.056, 2.052, 2.048, 2.045];
/** t crítico bicaudal de 95% para `gl` graus de liberdade (acima de 29, a normal: 1,96) */
export const t95 = (gl: number): number => (gl < 1 ? NaN : T95[gl - 1] ?? 1.96);
const r3 = (n: number): number => Math.round(n * 1000) / 1000;
export type Intervalo = { n: number; media: number; desvio: number; erroPadrao: number; ic95: [number, number]; meiaLargura: number };
/** precisa de pelo menos 2 valores: com 1 não existe desvio, e não se inventa um */
export function intervalo(valores: readonly number[]): Intervalo | null {
  const v = valores.filter((x) => Number.isFinite(x));
  if (v.length < 2) return null;
  const media = v.reduce((s, x) => s + x, 0) / v.length;
  const desvio = Math.sqrt(v.reduce((s, x) => s + (x - media) ** 2, 0) / (v.length - 1));
  const erroPadrao = desvio / Math.sqrt(v.length), meia = t95(v.length - 1) * erroPadrao;
  return { n: v.length, media: r3(media), desvio: r3(desvio), erroPadrao: r3(erroPadrao), ic95: [r3(media - meia), r3(media + meia)], meiaLargura: r3(meia) };
}

export type Erro = { baixo: number; alto: number; n?: number };
export type BarrasComErro = { erros: (Erro | null)[]; tipo: string };
/**
 * Lê o erro de cada barra do JSON do bloco, na mesma ordem e com o mesmo filtro das barras desenhadas.
 * `erro`: 2 → valor ± 2. `min`/`max`: os limites. `valores`: [..] → a barra é a média e o erro, o intervalo de 95%.
 * `tipoErro` (texto livre e curto, ex.: "desvio padrão") nomeia o que a haste é; com `valores` é sempre o intervalo de 95%.
 */
export function errosDasBarras(json: string): BarrasComErro | null {
  let o: any;
  try { o = JSON.parse(json); } catch { return null; }
  if (!Array.isArray(o?.barras)) return null;
  let amostra = false;
  const linhas = o.barras.map((b: any) => {
    const label = typeof (b?.rotulo ?? b?.label) === "string" ? String(b.rotulo ?? b.label) : "";
    const ic = Array.isArray(b?.valores) ? intervalo(b.valores.map(Number)) : null;
    if (ic) { amostra = true; return { label, valor: ic.media, erro: { baixo: Math.max(0, ic.ic95[0]), alto: ic.ic95[1], n: ic.n } as Erro }; }
    const valor = typeof b?.valor === "number" ? b.valor : Number(b?.valor);
    const e = Number(b?.erro), mi = Number(b?.min), ma = Number(b?.max);
    const erro: Erro | null = Number.isFinite(e) && e > 0 ? { baixo: Math.max(0, valor - e), alto: valor + e } : Number.isFinite(mi) && Number.isFinite(ma) && mi <= valor && ma >= valor && ma > mi ? { baixo: Math.max(0, mi), alto: ma } : null;
    return { label, valor, erro };
  });
  // o MESMO filtro do desenho (pontosValidos): barra inválida some dos dois lados, e os índices continuam casados
  const validas = linhas.filter((l: { label: string; valor: number }) => pontosValidos([{ label: l.label, valor: l.valor }]).length === 1).slice(0, pontosValidos(linhas).length);
  const erros = validas.map((l: { erro: Erro | null }) => l.erro);
  if (!erros.some(Boolean)) return null;
  const dito = typeof o.tipoErro === "string" ? o.tipoErro.replace(/\s+/g, " ").trim().slice(0, 40) : "";
  return { erros, tipo: amostra ? "intervalo de confiança de 95%" : dito || "margem informada" };
}
/** o JSON com `valores` vira o JSON de sempre (valor = média), para o desenho e o leitor de tela usarem um número só */
export function comMedias(json: string): string {
  try {
    const o = JSON.parse(json);
    if (!Array.isArray(o?.barras)) return json;
    return JSON.stringify({ ...o, barras: o.barras.map((b: any) => { const ic = Array.isArray(b?.valores) ? intervalo(b.valores.map(Number)) : null; return ic ? { ...b, valor: ic.media } : b; }) });
  } catch { return json; }
}

const esc = (t: string): string => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const br = (v: number): string => v.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
/** passo "redondo" do eixo: 1, 2 ou 5 vezes uma potência de 10, para caber em cerca de 5 marcas */
export function passoDoEixo(max: number): number {
  if (!(max > 0)) return 1;
  const bruto = max / 5, pot = 10 ** Math.floor(Math.log10(bruto)), f = bruto / pot;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * pot;
}
export const pxDaFigura = (larguraMm: number, alturaMm: number, dpi = 300): { largura: number; altura: number } => ({ largura: Math.round((larguraMm / 25.4) * dpi), altura: Math.round((alturaMm / 25.4) * dpi) });
/** largura padrão de uma coluna de revista (85 mm) ou de duas (175 mm) */
export function figuraSvg(g: Grafico, e: BarrasComErro | null, o: { larguraMm?: number; alturaMm?: number } = {}): string {
  const W = o.larguraMm ?? 85, H = o.alturaMm ?? 60, mE = 12, mD = 3, mC = 7, mB = 15;
  const topo = Math.max(...g.pontos.map((p, i) => e?.erros[i]?.alto ?? p.valor), 0);
  const passo = passoDoEixo(topo), max = Math.max(passo, Math.ceil(topo / passo) * passo);
  const aw = W - mE - mD, ah = H - mC - mB, y = (v: number) => mC + ah - (v / max) * ah, lb = aw / g.pontos.length, bw = lb * 0.6;
  const marcas: string[] = [];
  for (let v = 0; v <= max + passo / 1e6; v += passo) marcas.push(`<line x1="${mE}" x2="${W - mD}" y1="${y(v).toFixed(2)}" y2="${y(v).toFixed(2)}" stroke="#d0d0d0" stroke-width="0.15"/><text x="${mE - 1}" y="${(y(v) + 0.8).toFixed(2)}" text-anchor="end">${esc(br(r3(v)))}</text>`);
  const barras = g.pontos.map((p, i) => {
    const cx = mE + lb * i + lb / 2, er = e?.erros[i];
    const haste = er ? `<g stroke="#000" stroke-width="0.25"><line x1="${cx.toFixed(2)}" x2="${cx.toFixed(2)}" y1="${y(er.alto).toFixed(2)}" y2="${y(er.baixo).toFixed(2)}"/><line x1="${(cx - 1).toFixed(2)}" x2="${(cx + 1).toFixed(2)}" y1="${y(er.alto).toFixed(2)}" y2="${y(er.alto).toFixed(2)}"/><line x1="${(cx - 1).toFixed(2)}" x2="${(cx + 1).toFixed(2)}" y1="${y(er.baixo).toFixed(2)}" y2="${y(er.baixo).toFixed(2)}"/></g>` : "";
    return `<rect x="${(cx - bw / 2).toFixed(2)}" y="${y(p.valor).toFixed(2)}" width="${bw.toFixed(2)}" height="${(y(0) - y(p.valor)).toFixed(2)}" fill="#4a4a4a"/>${haste}<text x="${cx.toFixed(2)}" y="${(mC + ah + 3.2).toFixed(2)}" text-anchor="middle">${esc(p.label.length > 14 ? `${p.label.slice(0, 13)}…` : p.label)}</text>`;
  });
  const legenda = `${g.titulo}${(g.unidade ?? "").trim() ? ` (${g.unidade!.trim()})` : ""}.${e ? ` Hastes: ${e.tipo}.` : ""} Fonte: ${g.fonte}.`;
  return [`<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}" font-family="Helvetica, Arial, sans-serif" font-size="2.3" fill="#000">`, `<title>${esc(g.titulo)}</title>`, `<rect width="${W}" height="${H}" fill="#fff"/>`, ...marcas,
    `<line x1="${mE}" x2="${mE}" y1="${mC}" y2="${mC + ah}" stroke="#000" stroke-width="0.25"/><line x1="${mE}" x2="${W - mD}" y1="${mC + ah}" y2="${mC + ah}" stroke="#000" stroke-width="0.25"/>`, ...barras,
    `<text x="${mE}" y="${H - 4.5}" font-size="2.1">${esc(legenda.length > 110 ? `${legenda.slice(0, 109)}…` : legenda)}</text>`, "</svg>"].join("");
}
