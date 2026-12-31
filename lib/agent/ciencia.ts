/** CONTAS DE CIÊNCIA (PURO): estatística, sequências biológicas e massa molar. Sem rede e sem `eval`.
 *  São as contas que o modelo erra de cabeça; as ferramentas de lib/agent/toolsCiencia só embrulham isto. */

// ───────────── estatística ─────────────
const soma = (v: readonly number[]) => v.reduce((a, b) => a + b, 0);
export type Descricao = { n: number; media: number; mediana: number; desvio: number; min: number; max: number; q1: number; q3: number; ic95: [number, number] | null };
const quantil = (o: readonly number[], p: number) => { const i = (o.length - 1) * p, b = Math.floor(i); return o[b] + (o[Math.min(b + 1, o.length - 1)] - o[b]) * (i - b); };
const variancia = (v: readonly number[], m: number) => v.length > 1 ? soma(v.map((x) => (x - m) ** 2)) / (v.length - 1) : 0;

function lnGama(x: number): number {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let y = x, t = x + 5.5; t -= (x + 0.5) * Math.log(t);
  let s = 1.000000000190015; for (const k of c) s += k / ++y;
  return -t + Math.log(2.5066282746310005 * s / x);
}
function betaCf(a: number, b: number, x: number): number {
  const qab = a + b, qap = a + 1, qam = a - 1; let c = 1, d = 1 - qab * x / qap; if (Math.abs(d) < 1e-30) d = 1e-30; d = 1 / d; let h = d;
  for (let m = 1; m <= 300; m++) {
    const m2 = 2 * m; let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < 1e-30) d = 1e-30; c = 1 + aa / c; if (Math.abs(c) < 1e-30) c = 1e-30; d = 1 / d; h *= d * c;
    aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
    d = 1 + aa * d; if (Math.abs(d) < 1e-30) d = 1e-30; c = 1 + aa / c; if (Math.abs(c) < 1e-30) c = 1e-30; d = 1 / d;
    const del = d * c; h *= del; if (Math.abs(del - 1) < 3e-14) break;
  }
  return h;
}
/** beta incompleta regularizada I_x(a,b) */
export function betaInc(x: number, a: number, b: number): number {
  if (x <= 0) return 0; if (x >= 1) return 1;
  const bt = Math.exp(lnGama(a + b) - lnGama(a) - lnGama(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? bt * betaCf(a, b, x) / a : 1 - bt * betaCf(b, a, 1 - x) / b;
}
/** p bicaudal de um t com gl graus de liberdade */
export const pDoT = (t: number, gl: number): number => gl > 0 && Number.isFinite(t) ? betaInc(gl / (gl + t * t), gl / 2, 0.5) : NaN;
/** t crítico bicaudal (por bisseção) */
export function tCritico(gl: number, alfa = 0.05): number { let lo = 0, hi = 1000; for (let i = 0; i < 200; i++) { const m = (lo + hi) / 2; if (pDoT(m, gl) > alfa) lo = m; else hi = m; } return (lo + hi) / 2; }
/** inversa da normal padrão (Acklam) */
export function zDe(p: number): number {
  if (!(p > 0 && p < 1)) return NaN;
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239], b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783], d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  if (p < 0.02425) { const q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  if (p > 1 - 0.02425) return -zDe(1 - p);
  const q = p - 0.5, r = q * q;
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

export function descrever(v: readonly number[]): Descricao | null {
  const x = v.filter(Number.isFinite); if (!x.length) return null;
  const o = [...x].sort((a, b) => a - b), media = soma(x) / x.length, desvio = Math.sqrt(variancia(x, media));
  const meia = x.length > 1 ? tCritico(x.length - 1) * desvio / Math.sqrt(x.length) : NaN;
  return { n: x.length, media, mediana: quantil(o, 0.5), desvio, min: o[0], max: o[o.length - 1], q1: quantil(o, 0.25), q3: quantil(o, 0.75), ic95: x.length > 1 ? [media - meia, media + meia] : null };
}
export type Comparacao = { t: number; gl: number; p: number; diferenca: number; ic95: [number, number]; d: number; leitura: string };
/** teste t de Welch (variâncias diferentes), bicaudal, com o tamanho de efeito d de Cohen */
export function compararMedias(a: readonly number[], b: readonly number[]): Comparacao | null {
  const x = a.filter(Number.isFinite), y = b.filter(Number.isFinite); if (x.length < 2 || y.length < 2) return null;
  const mx = soma(x) / x.length, my = soma(y) / y.length, vx = variancia(x, mx), vy = variancia(y, my), ex = vx / x.length, ey = vy / y.length, ep = Math.sqrt(ex + ey);
  if (ep === 0) return null;
  const t = (mx - my) / ep, gl = (ex + ey) ** 2 / (ex ** 2 / (x.length - 1) + ey ** 2 / (y.length - 1)), p = pDoT(t, gl), meia = tCritico(gl) * ep;
  const sp = Math.sqrt(((x.length - 1) * vx + (y.length - 1) * vy) / (x.length + y.length - 2)), d = sp ? (mx - my) / sp : 0, ad = Math.abs(d);
  const tam = ad < 0.2 ? "desprezível" : ad < 0.5 ? "pequeno" : ad < 0.8 ? "médio" : "grande";
  return { t, gl, p, diferenca: mx - my, ic95: [mx - my - meia, mx - my + meia], d, leitura: `${p < 0.05 ? "A diferença passa no teste a 5%" : "A diferença não passa no teste a 5%"}; efeito ${tam}. Com amostras deste tamanho, isso é indício, não prova.` };
}
export type Correlacao = { r: number; n: number; p: number; r2: number };
export function correlacao(a: readonly number[], b: readonly number[]): Correlacao | null {
  const n = Math.min(a.length, b.length); if (n < 3) return null;
  const x = a.slice(0, n), y = b.slice(0, n), mx = soma(x) / n, my = soma(y) / n;
  const sxy = soma(x.map((v, i) => (v - mx) * (y[i] - my))), sx = soma(x.map((v) => (v - mx) ** 2)), sy = soma(y.map((v) => (v - my) ** 2));
  if (!sx || !sy) return null;
  const r = Math.max(-1, Math.min(1, sxy / Math.sqrt(sx * sy)));
  return { r, n, r2: r * r, p: Math.abs(r) === 1 ? 0 : pDoT(r * Math.sqrt((n - 2) / (1 - r * r)), n - 2) };
}
/** pessoas POR GRUPO para comparar duas médias, dado o efeito d esperado (aproximação normal) */
export function tamanhoDaAmostra(d: number, o: { alfa?: number; poder?: number } = {}): number | null {
  const alfa = o.alfa ?? 0.05, poder = o.poder ?? 0.8;
  if (!(d > 0) || !(alfa > 0 && alfa < 1) || !(poder > 0 && poder < 1)) return null;
  return Math.ceil(2 * ((zDe(1 - alfa / 2) + zDe(poder)) / d) ** 2);
}

// ───────────── sequências ─────────────
const CODONS = "TTT F TTC F TTA L TTG L CTT L CTC L CTA L CTG L ATT I ATC I ATA I ATG M GTT V GTC V GTA V GTG V TCT S TCC S TCA S TCG S CCT P CCC P CCA P CCG P ACT T ACC T ACA T ACG T GCT A GCC A GCA A GCG A TAT Y TAC Y TAA * TAG * CAT H CAC H CAA Q CAG Q AAT N AAC N AAA K AAG K GAT D GAC D GAA E GAG E TGT C TGC C TGA * TGG W CGT R CGC R CGA R CGG R AGT S AGC S AGA R AGG R GGT G GGC G GGA G GGG G".split(" ");
const TABELA: Record<string, string> = Object.fromEntries(CODONS.flatMap((_, i) => i % 2 ? [] : [[CODONS[i], CODONS[i + 1]]]));
const PAR: Record<string, string> = { A: "T", T: "A", G: "C", C: "G", U: "A", N: "N" };
const MASSA_AA: Record<string, number> = { A: 71.0788, R: 156.1875, N: 114.1038, D: 115.0886, C: 103.1388, E: 129.1155, Q: 128.1307, G: 57.0519, H: 137.1411, I: 113.1594, L: 113.1594, K: 128.1741, M: 131.1926, F: 147.1766, P: 97.1167, S: 87.0782, T: 101.1051, W: 186.2132, Y: 163.176, V: 99.1326 };
export type TipoSeq = "dna" | "rna" | "proteina";
/** tira cabeçalho FASTA, espaços e números; maiúsculas */
export const limparSeq = (s: string): string => s.split("\n").filter((l) => !l.startsWith(">")).join("").replace(/[\s\d]/g, "").toUpperCase();
export function tipoDaSeq(s: string): TipoSeq | null { return !s ? null : /^[ACGTN]+$/.test(s) ? "dna" : /^[ACGUN]+$/.test(s) ? "rna" : /^[ACDEFGHIKLMNPQRSTVWY*]+$/.test(s) ? "proteina" : null; }
export const conteudoGC = (s: string): number => s.length ? (s.match(/[GC]/g)?.length ?? 0) / s.length : 0;
export const reversoComplementar = (dna: string): string => [...dna].reverse().map((c) => PAR[c] ?? "N").join("");
export const transcrever = (dna: string): string => dna.replace(/T/g, "U");
/** traduz no quadro dado (0, 1 ou 2); `ateParada` corta no primeiro códon de parada */
export function traduzir(seq: string, quadro = 0, ateParada = false): string {
  const d = seq.replace(/U/g, "T"); let out = "";
  for (let i = quadro; i + 3 <= d.length; i += 3) { const aa = TABELA[d.slice(i, i + 3)] ?? "X"; if (aa === "*" && ateParada) break; out += aa; }
  return out;
}
/** massa de uma proteína em daltons (média), já com a água das pontas */
export const massaDaProteina = (p: string): number | null => { let m = 18.0153; for (const c of p.replace(/\*/g, "")) { if (!MASSA_AA[c]) return null; m += MASSA_AA[c]; } return m; };
/** temperatura de fusão de um iniciador: regra de Wallace até 13 bases, fórmula de GC acima disso */
export const tmDoIniciador = (dna: string): number => { const gc = dna.match(/[GC]/g)?.length ?? 0, at = dna.length - gc; return dna.length < 14 ? 2 * at + 4 * gc : 64.9 + 41 * (gc - 16.4) / dna.length; };

// ───────────── massa molar ─────────────
const M: Record<string, number> = { H: 1.008, He: 4.0026, Li: 6.94, Be: 9.0122, B: 10.81, C: 12.011, N: 14.007, O: 15.999, F: 18.998, Ne: 20.18, Na: 22.99, Mg: 24.305, Al: 26.982, Si: 28.085, P: 30.974, S: 32.06, Cl: 35.45, Ar: 39.948, K: 39.098, Ca: 40.078, Sc: 44.956, Ti: 47.867, V: 50.942, Cr: 51.996, Mn: 54.938, Fe: 55.845, Co: 58.933, Ni: 58.693, Cu: 63.546, Zn: 65.38, Ga: 69.723, Ge: 72.63, As: 74.922, Se: 78.971, Br: 79.904, Kr: 83.798, Rb: 85.468, Sr: 87.62, Y: 88.906, Zr: 91.224, Nb: 92.906, Mo: 95.95, Ru: 101.07, Rh: 102.91, Pd: 106.42, Ag: 107.87, Cd: 112.41, In: 114.82, Sn: 118.71, Sb: 121.76, Te: 127.6, I: 126.9, Xe: 131.29, Cs: 132.91, Ba: 137.33, La: 138.91, Ce: 140.12, W: 183.84, Pt: 195.08, Au: 196.97, Hg: 200.59, Pb: 207.2, Bi: 208.98, U: 238.03 };
export type Formula = { massa: number; atomos: Record<string, number>; composicao: { elemento: string; pct: number }[] };
/** "C6H12O6", "Ca(OH)2", "CuSO4·5H2O" (ponto ou asterisco para a água de hidratação). Elemento desconhecido = erro. */
export function massaMolar(formula: string): Formula | { erro: string } {
  const f = formula.replace(/\s/g, "").replace(/[₀-₉]/g, (c) => String(c.charCodeAt(0) - 0x2080));
  if (!f) return { erro: "fórmula vazia" };
  const total: Record<string, number> = {};
  for (const parte of f.split(/[·.*]/)) {
    const m = /^(\d+)?(.+)$/.exec(parte); if (!m) return { erro: "fórmula inválida" };
    const vezes = Number(m[1] ?? 1), pilha: Record<string, number>[] = [{}]; let i = 0; const s = m[2];
    while (i < s.length) {
      const c = s[i];
      if (c === "(" || c === "[") { pilha.push({}); i++; }
      else if (c === ")" || c === "]") { if (pilha.length < 2) return { erro: "parêntese sem par" }; i++; const n = /^\d+/.exec(s.slice(i)); if (n) i += n[0].length; const g = pilha.pop()!; for (const [e, q] of Object.entries(g)) pilha[pilha.length - 1][e] = (pilha[pilha.length - 1][e] ?? 0) + q * Number(n?.[0] ?? 1); }
      else { const e = /^[A-Z][a-z]?/.exec(s.slice(i)); if (!e) return { erro: `não entendi “${s.slice(i, i + 3)}”` }; if (!M[e[0]]) return { erro: `elemento desconhecido: ${e[0]}` }; i += e[0].length; const n = /^\d+/.exec(s.slice(i)); if (n) i += n[0].length; pilha[pilha.length - 1][e[0]] = (pilha[pilha.length - 1][e[0]] ?? 0) + Number(n?.[0] ?? 1); }
    }
    if (pilha.length !== 1) return { erro: "parêntese sem par" };
    for (const [e, q] of Object.entries(pilha[0])) total[e] = (total[e] ?? 0) + q * vezes;
  }
  const massa = Object.entries(total).reduce((a, [e, q]) => a + M[e] * q, 0);
  if (!massa) return { erro: "fórmula vazia" };
  return { massa, atomos: total, composicao: Object.entries(total).map(([e, q]) => ({ elemento: e, pct: (M[e] * q / massa) * 100 })).sort((a, b) => b.pct - a.pct) };
}
