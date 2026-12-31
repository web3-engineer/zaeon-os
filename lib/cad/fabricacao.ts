/**
 * CONFERÊNCIA PARA FABRICAÇÃO (PURO): antes de mandar a chapa para o corte ou a peça para a impressora, diz o que a
 * máquina não faz e quanto material vai. Os limites são VALORES DE REFERÊNCIA de oficina (regra de bolso por processo);
 * cada oficina e cada impressora tem os seus, então isto é uma triagem, não um aceite. Medidas em milímetros.
 */
import { caixaDa, conferirPerfil, type Forma, type Perfil } from "./perfil2d";

export type Processo = { id: string; nome: string; /** largura do rasgo que a ferramenta tira */ rasgo: number; espessuraMax: number; /** menor furo = fator × espessura, nunca abaixo de furoMin */ furoFator: number; furoMin: number; /** menor parede entre dois cortes = fator × espessura */ ponteFator: number; mesa: [number, number]; /** raio mínimo de canto interno (fresa); 0 = faz canto vivo */ cantoInterno: number };
export const PROCESSOS: Processo[] = [
  { id: "laser", nome: "Laser", rasgo: 0.2, espessuraMax: 20, furoFator: 1, furoMin: 0.5, ponteFator: 1, mesa: [3000, 1500], cantoInterno: 0 },
  { id: "plasma", nome: "Plasma", rasgo: 1.5, espessuraMax: 40, furoFator: 1.5, furoMin: 4, ponteFator: 1.5, mesa: [3000, 1500], cantoInterno: 0 },
  { id: "jato", nome: "Jato de água", rasgo: 0.9, espessuraMax: 100, furoFator: 1, furoMin: 1.5, ponteFator: 1, mesa: [3000, 1500], cantoInterno: 0 },
  { id: "fresa", nome: "Fresadora CNC (fresa de 3 mm)", rasgo: 3, espessuraMax: 25, furoFator: 0, furoMin: 3, ponteFator: 1, mesa: [2500, 1250], cantoInterno: 1.5 },
];
export const processoPorId = (id: string): Processo => PROCESSOS.find((p) => p.id === id) ?? PROCESSOS[0];

/** g/cm³ */
export const DENSIDADES: [RegExp, number, string][] = [[/inox/i, 8.0, "aço inox"], [/a[çc]o|steel/i, 7.85, "aço"], [/alum[ií]nio/i, 2.7, "alumínio"], [/lat[ãa]o/i, 8.5, "latão"], [/acr[ií]lico/i, 1.19, "acrílico"], [/mdf/i, 0.75, "MDF"], [/compensado|madeira/i, 0.6, "madeira"]];
const n = (v: number, casas = 1) => Number(v.toFixed(casas)).toLocaleString("pt-BR");

const perimetro = (f: Forma): number => f.tipo === "circulo" ? Math.PI * f.diametro : f.tipo === "retangulo" ? 2 * (f.largura + f.altura) - (8 - 2 * Math.PI) * (f.raio ?? 0) : f.pontos.reduce((s, p, i) => { const q = f.pontos[(i + 1) % f.pontos.length]; return s + Math.hypot(q[0] - p[0], q[1] - p[1]); }, 0);
const area = (f: Forma): number => f.tipo === "circulo" ? (Math.PI * f.diametro ** 2) / 4 : f.tipo === "retangulo" ? f.largura * f.altura - (4 - Math.PI) * (f.raio ?? 0) ** 2 : Math.abs(f.pontos.reduce((s, p, i) => { const q = f.pontos[(i + 1) % f.pontos.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;

export type ConferenciaDeCorte = { problemas: string[]; avisos: string[]; comprimentoDeCorte: number; perfuracoes: number; areaMm2: number; massaG?: number; material?: string };
export function conferirCorte(p: Perfil, proc: Processo): ConferenciaDeCorte {
  const problemas = [...conferirPerfil(p)], avisos: string[] = [], e = p.espessura ?? 0;
  if (problemas.some((x) => x.includes("inválida"))) return { problemas, avisos, comprimentoDeCorte: 0, perfuracoes: 0, areaMm2: 0 };
  if (!(e > 0)) avisos.push("Sem a espessura não dá para conferir furo mínimo, parede entre cortes nem peso.");
  if (e > proc.espessuraMax) problemas.push(`${proc.nome} corta até cerca de ${n(proc.espessuraMax)} mm; a chapa tem ${n(e)} mm.`);
  const c = caixaDa(p.contorno), L = c.x1 - c.x0, A = c.y1 - c.y0, [mx, my] = proc.mesa;
  if (!((L <= mx && A <= my) || (L <= my && A <= mx))) problemas.push(`A peça tem ${n(L)} × ${n(A)} mm e não cabe na mesa de referência (${n(mx)} × ${n(my)} mm).`);
  const furoMinimo = Math.max(proc.furoMin, proc.furoFator * e), ponte = proc.ponteFator * e;
  p.cortes.forEach((f, i) => {
    if (f.tipo === "circulo" && f.diametro < furoMinimo) problemas.push(`O furo ${i + 1} tem ${n(f.diametro, 2)} mm; em ${proc.nome.toLowerCase()} nesta espessura o menor furo fica perto de ${n(furoMinimo, 2)} mm. Aumente o furo ou deixe para furar depois.`);
    if (proc.cantoInterno > 0 && f.tipo !== "circulo" && (f.tipo === "poligono" || (f.raio ?? 0) < proc.cantoInterno)) avisos.push(`O corte ${i + 1} tem canto interno vivo; a fresa deixa um raio de ${n(proc.cantoInterno)} mm em cada canto.`);
    for (let j = i + 1; j < p.cortes.length; j++) {
      const g = p.cortes[j];
      let vao: number;
      if (f.tipo === "circulo" && g.tipo === "circulo") vao = Math.hypot(f.cx - g.cx, f.cy - g.cy) - (f.diametro + g.diametro) / 2;
      else { const a = caixaDa(f), b = caixaDa(g), dx = Math.max(a.x0 - b.x1, b.x0 - a.x1, 0), dy = Math.max(a.y0 - b.y1, b.y0 - a.y1, 0); vao = dx || dy ? Math.hypot(dx, dy) : -1; }
      if (vao < 0) problemas.push(`Os cortes ${i + 1} e ${j + 1} se sobrepõem.`);
      else if (e > 0 && vao < ponte) problemas.push(`Entre os cortes ${i + 1} e ${j + 1} sobram ${n(vao, 2)} mm de material; o mínimo de referência é ${n(ponte, 2)} mm.`);
    }
  });
  if (proc.cantoInterno === 0 && proc.rasgo >= 0.9) avisos.push(`O rasgo de ${proc.nome.toLowerCase()} tira cerca de ${n(proc.rasgo)} mm; se o encaixe é justo, combine a compensação com a oficina.`);
  const areaMm2 = Math.max(0, area(p.contorno) - p.cortes.reduce((s, f) => s + area(f), 0));
  const d = p.material ? DENSIDADES.find(([re]) => re.test(p.material!)) : undefined;
  return { problemas, avisos, comprimentoDeCorte: perimetro(p.contorno) + p.cortes.reduce((s, f) => s + perimetro(f), 0), perfuracoes: 1 + p.cortes.length, areaMm2, ...(d && e > 0 ? { massaG: (areaMm2 * e * d[1]) / 1000, material: d[2] } : {}) };
}

/** g/cm³ */
export const FILAMENTOS: Record<string, { nome: string; densidade: number }> = { pla: { nome: "PLA", densidade: 1.24 }, petg: { nome: "PETG", densidade: 1.27 }, abs: { nome: "ABS", densidade: 1.04 }, tpu: { nome: "TPU (flexível)", densidade: 1.21 } };
export const MESA_PADRAO: [number, number, number] = [220, 220, 250];
export type ConferenciaDeImpressao = { problemas: string[]; avisos: string[]; massaMaxG: number; filamentoMaxM: number; custoMax?: number };
/**
 * `volumeMm3` é o da peça maciça: a impressora, com preenchimento parcial, gasta MENOS que isto. Por isso tudo aqui é teto.
 * Tempo de impressão não é estimado: depende do fatiador, do bico e da velocidade.
 */
export function conferirImpressao(o: { volumeMm3: number; tamanho: [number, number, number]; filamento?: string; mesa?: [number, number, number]; precoPorKg?: number; diametro?: number }): ConferenciaDeImpressao {
  const problemas: string[] = [], avisos: string[] = [];
  const fil = FILAMENTOS[o.filamento ?? "pla"] ?? FILAMENTOS.pla, mesa = (o.mesa ?? MESA_PADRAO).map((v) => (Number.isFinite(v) && v > 0 ? v : 0)) as [number, number, number];
  const vol = Number.isFinite(o.volumeMm3) && o.volumeMm3 > 0 ? o.volumeMm3 : 0, t = o.tamanho.map((v) => (Number.isFinite(v) && v > 0 ? v : 0)) as [number, number, number];
  if (!vol || t.some((v) => !v)) problemas.push("A peça não tem volume para imprimir.");
  if (mesa.some((v) => !v)) problemas.push("Diga o tamanho da mesa da impressora (largura, profundidade e altura).");
  else if (vol) {
    const cabeEmPe = Math.max(t[0], t[1]) <= Math.max(mesa[0], mesa[1]) && Math.min(t[0], t[1]) <= Math.min(mesa[0], mesa[1]) && t[2] <= mesa[2];
    const a = [...t].sort((x, y) => x - y), b = [...mesa].sort((x, y) => x - y), cabeGirada = a.every((v, i) => v <= b[i]);
    if (!cabeEmPe && cabeGirada) avisos.push("Do jeito que está não cabe, mas cabe se você deitar a peça na mesa.");
    else if (!cabeEmPe) problemas.push(`A peça tem ${n(t[0])} × ${n(t[1])} × ${n(t[2])} mm e não cabe na impressora de ${n(mesa[0])} × ${n(mesa[1])} × ${n(mesa[2])} mm. Diminua a peça ou divida em partes.`);
    if (Math.min(...t) < 1.2) avisos.push("A menor medida da peça é menor que 1,2 mm: pode sair frágil ou nem imprimir com bico de 0,4 mm.");
  }
  const massaMaxG = (vol / 1000) * fil.densidade, d = o.diametro && o.diametro > 0 ? o.diametro : 1.75, filamentoMaxM = vol / (Math.PI * (d / 2) ** 2) / 1000;
  const preco = Number.isFinite(o.precoPorKg) && (o.precoPorKg as number) > 0 ? (o.precoPorKg as number) : undefined;
  return { problemas, avisos, massaMaxG, filamentoMaxM, ...(preco ? { custoMax: (massaMaxG / 1000) * preco } : {}) };
}
