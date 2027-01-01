/**
 * PEÇA POR FÓRMULA (PURO): a forma é uma função f(x, y, z) que dá negativo dentro e positivo fora. Cada modelo tem
 * poucos parâmetros (um controle deslizante por parâmetro); `malhar` percorre uma grade e tira a casca em triângulos
 * (tetraedros marchantes, que fecham a malha sem buracos), e `stlBinario` grava o arquivo que a impressora 3D lê.
 * Medidas em milímetros. Nada sai do aparelho.
 */
export type Parametro = { chave: string; nome: string; min: number; max: number; passo: number; padrao: number; unidade?: string };
export type Valores = Record<string, number>;
export type Modelo = {
  id: string; nome: string; paraQue: string; parametros: Parametro[];
  /** metade da caixa que contém a peça, em cada eixo */
  meiaCaixa: (p: Valores) => [number, number, number];
  f: (x: number, y: number, z: number, p: Valores) => number;
  /** o que a combinação de valores tem de errado, em palavras; vazio = pode fazer */
  conferir?: (p: Valores) => string[];
};

const caixaArredondada = (x: number, y: number, z: number, a: number, b: number, c: number, r: number) => {
  const qx = Math.abs(x) - a + r, qy = Math.abs(y) - b + r, qz = Math.abs(z) - c + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
};
const DOIS_PI = Math.PI * 2;

export const MODELOS: Modelo[] = [
  {
    id: "bloco", nome: "Bloco de cantos arredondados", paraQue: "Base, calço ou tampa. O furo no meio é opcional.",
    parametros: [
      { chave: "largura", nome: "Largura", min: 10, max: 120, passo: 1, padrao: 60, unidade: "mm" }, { chave: "profundidade", nome: "Profundidade", min: 10, max: 120, passo: 1, padrao: 40, unidade: "mm" },
      { chave: "altura", nome: "Altura", min: 4, max: 80, passo: 1, padrao: 20, unidade: "mm" }, { chave: "canto", nome: "Raio do canto", min: 0, max: 20, passo: 0.5, padrao: 4, unidade: "mm" },
      { chave: "furo", nome: "Diâmetro do furo", min: 0, max: 60, passo: 0.5, padrao: 10, unidade: "mm" },
    ],
    meiaCaixa: (p) => [p.largura / 2, p.profundidade / 2, p.altura / 2],
    f: (x, y, z, p) => { const r = Math.min(p.canto, p.largura / 2, p.profundidade / 2, p.altura / 2); const d = caixaArredondada(x, y, z, p.largura / 2, p.profundidade / 2, p.altura / 2, r); return p.furo > 0 ? Math.max(d, p.furo / 2 - Math.hypot(x, y)) : d; },
    conferir: (p) => [p.furo >= Math.min(p.largura, p.profundidade) - 4 ? "O furo deixa menos de 2 mm de parede. Diminua o furo ou aumente o bloco." : "", p.canto > Math.min(p.largura, p.profundidade, p.altura) / 2 ? "O raio do canto é maior que metade do menor lado; usei o máximo que cabe." : ""].filter(Boolean),
  },
  {
    id: "anel", nome: "Anel (toro)", paraQue: "Anel de vedação, alça ou espaçador redondo.",
    parametros: [{ chave: "raio", nome: "Raio do anel", min: 8, max: 60, passo: 0.5, padrao: 25, unidade: "mm" }, { chave: "tubo", nome: "Raio do tubo", min: 1, max: 20, passo: 0.5, padrao: 6, unidade: "mm" }],
    meiaCaixa: (p) => [p.raio + p.tubo, p.raio + p.tubo, p.tubo],
    f: (x, y, z, p) => Math.hypot(Math.hypot(x, y) - p.raio, z) - p.tubo,
    conferir: (p) => (p.tubo >= p.raio ? ["O tubo é tão grosso quanto o anel: o furo do meio some. Diminua o raio do tubo."] : []),
  },
  {
    id: "giroide", nome: "Cubo de treliça giroide", paraQue: "Peça leve e rígida: o miolo é uma parede contínua em ondas, que a impressora faz sem suporte.",
    parametros: [{ chave: "lado", nome: "Lado do cubo", min: 15, max: 80, passo: 1, padrao: 40, unidade: "mm" }, { chave: "celula", nome: "Tamanho da célula", min: 6, max: 40, passo: 1, padrao: 16, unidade: "mm" }, { chave: "parede", nome: "Espessura da parede", min: 0.8, max: 6, passo: 0.1, padrao: 1.6, unidade: "mm" }],
    meiaCaixa: (p) => [p.lado / 2, p.lado / 2, p.lado / 2],
    f: (x, y, z, p) => {
      const k = DOIS_PI / p.celula, g = Math.sin(k * x) * Math.cos(k * y) + Math.sin(k * y) * Math.cos(k * z) + Math.sin(k * z) * Math.cos(k * x);
      // |∇g| fica perto de 1,5·k: dividir por isso transforma o valor em distância aproximada
      return Math.max(Math.abs(g) / (1.5 * k) - p.parede / 2, Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) - p.lado / 2);
    },
    conferir: (p) => [p.parede > p.celula / 3 ? "A parede é grossa demais para a célula: os vazios fecham. Aumente a célula ou afine a parede." : "", p.celula > p.lado ? "A célula é maior que o cubo: a treliça não chega a repetir." : ""].filter(Boolean),
  },
];
export const modeloPorId = (id: string): Modelo => MODELOS.find((m) => m.id === id) ?? MODELOS[0];
/** os valores da pessoa, cada um preso entre o mínimo e o máximo do parâmetro; o que falta ou não é número vira o padrão */
export function valoresValidos(m: Modelo, v: Partial<Valores> | undefined): Valores {
  const o: Valores = {};
  for (const p of m.parametros) { const n = Number(v?.[p.chave]); o[p.chave] = Number.isFinite(n) ? Math.min(p.max, Math.max(p.min, n)) : p.padrao; }
  return o;
}

export const MIN_DETALHE = 12, MAX_DETALHE = 64;
export type Malha = { /** x,y,z de cada vértice */ vertices: Float32Array; /** três índices por triângulo, normal para fora */ triangulos: Uint32Array };

// o cubo em 6 tetraedros que dividem a mesma diagonal 0–6: cubos vizinhos casam as faces e a malha fecha
const CANTOS: [number, number, number][] = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]];
const TETRAS: [number, number, number, number][] = [[0, 5, 1, 6], [0, 1, 2, 6], [0, 2, 3, 6], [0, 3, 7, 6], [0, 7, 4, 6], [0, 4, 5, 6]];

export function malhar(m: Modelo, valores: Partial<Valores> | undefined, detalhe = 32): Malha {
  const p = valoresValidos(m, valores), [hx, hy, hz] = m.meiaCaixa(p);
  const n = Math.round(Math.min(MAX_DETALHE, Math.max(MIN_DETALHE, Number.isFinite(detalhe) ? detalhe : 32)));
  const passo = (2 * Math.max(hx, hy, hz)) / n;
  // uma célula de folga de cada lado: a casca nunca encosta na borda da grade, então sempre fecha
  const nx = Math.ceil((2 * hx) / passo) + 3, ny = Math.ceil((2 * hy) / passo) + 3, nz = Math.ceil((2 * hz) / passo) + 3;
  const ox = -((nx - 1) * passo) / 2, oy = -((ny - 1) * passo) / 2, oz = -((nz - 1) * passo) / 2;
  const id = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  const campo = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const v = m.f(ox + i * passo, oy + j * passo, oz + k * passo, p); campo[id(i, j, k)] = Number.isFinite(v) ? v : 1; }
  const pos = (g: number): [number, number, number] => { const i = g % nx, j = Math.floor(g / nx) % ny, k = Math.floor(g / (nx * ny)); return [ox + i * passo, oy + j * passo, oz + k * passo]; };
  const vs: number[] = [], ts: number[] = [], jaFeito = new Map<number, number>(), total = nx * ny * nz;
  // o ponto onde a casca corta a aresta entre dois nós da grade; um por aresta, para os triângulos vizinhos dividirem
  const corte = (a: number, b: number): number => {
    const lo = Math.min(a, b), hi = Math.max(a, b), chave = lo * total + hi, tem = jaFeito.get(chave);
    if (tem !== undefined) return tem;
    const fa = campo[lo], fb = campo[hi], t = fa === fb ? 0.5 : Math.min(0.999, Math.max(0.001, fa / (fa - fb))), A = pos(lo), B = pos(hi);
    vs.push(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
    const novo = vs.length / 3 - 1; jaFeito.set(chave, novo); return novo;
  };
  // Cada canto do triângulo é uma aresta da grade (par de nós). O sentido é decidido pelos PONTOS MÉDIOS dessas arestas,
  // que nunca coincidem: assim um triângulo quase sem área (casca passando rente a um nó) não sai virado ao contrário.
  type Aresta = [number, number];
  const tri = (ea: Aresta, eb: Aresta, ec: Aresta, dentro: number) => {
    const A0 = pos(ea[0]), A1 = pos(ea[1]), B0 = pos(eb[0]), B1 = pos(eb[1]), C0 = pos(ec[0]), C1 = pos(ec[1]), D = pos(dentro);
    const ax = (A0[0] + A1[0]) / 2, ay = (A0[1] + A1[1]) / 2, az = (A0[2] + A1[2]) / 2;
    const ux = (B0[0] + B1[0]) / 2 - ax, uy = (B0[1] + B1[1]) / 2 - ay, uz = (B0[2] + B1[2]) / 2 - az, wx = (C0[0] + C1[0]) / 2 - ax, wy = (C0[1] + C1[1]) / 2 - ay, wz = (C0[2] + C1[2]) / 2 - az;
    // a normal aponta para longe do nó que está dentro da peça
    const fora = (uy * wz - uz * wy) * (ax - D[0]) + (uz * wx - ux * wz) * (ay - D[1]) + (ux * wy - uy * wx) * (az - D[2]);
    const a = corte(ea[0], ea[1]), b = corte(eb[0], eb[1]), c = corte(ec[0], ec[1]);
    if (fora >= 0) ts.push(a, b, c); else ts.push(a, c, b);
  };
  const g = [0, 0, 0, 0, 0, 0, 0, 0];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let algumDentro = false, algumFora = false;
    for (let c = 0; c < 8; c++) { g[c] = id(i + CANTOS[c][0], j + CANTOS[c][1], k + CANTOS[c][2]); if (campo[g[c]] < 0) algumDentro = true; else algumFora = true; }
    if (!algumDentro || !algumFora) continue;
    for (const t of TETRAS) {
      const den: number[] = [], fo: number[] = [];
      for (const c of t) (campo[g[c]] < 0 ? den : fo).push(g[c]);
      if (den.length === 1) tri([den[0], fo[0]], [den[0], fo[1]], [den[0], fo[2]], den[0]);
      else if (den.length === 3) tri([fo[0], den[0]], [fo[0], den[1]], [fo[0], den[2]], den[0]);
      else if (den.length === 2) { const a: Aresta = [den[0], fo[0]], b: Aresta = [den[0], fo[1]], c: Aresta = [den[1], fo[1]], d: Aresta = [den[1], fo[0]]; tri(a, b, c, den[0]); tri(a, c, d, den[0]); }
    }
  }
  return { vertices: Float32Array.from(vs), triangulos: Uint32Array.from(ts) };
}

export type Medidas = { triangulos: number; volumeMm3: number; caixa: [number, number, number]; fechada: boolean };
export function medir(malha: Malha): Medidas {
  const { vertices: v, triangulos: t } = malha; let vol = 0; const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < v.length; i += 3) for (let e = 0; e < 3; e++) { if (v[i + e] < min[e]) min[e] = v[i + e]; if (v[i + e] > max[e]) max[e] = v[i + e]; }
  // fechada = toda aresta aparece uma vez em cada sentido
  const arestas = new Map<number, number>(), nv = v.length / 3 + 1;
  for (let i = 0; i < t.length; i += 3) {
    const a = t[i] * 3, b = t[i + 1] * 3, c = t[i + 2] * 3;
    vol += (v[a] * (v[b + 1] * v[c + 2] - v[b + 2] * v[c + 1]) - v[a + 1] * (v[b] * v[c + 2] - v[b + 2] * v[c]) + v[a + 2] * (v[b] * v[c + 1] - v[b + 1] * v[c])) / 6;
    for (const [x, y] of [[t[i], t[i + 1]], [t[i + 1], t[i + 2]], [t[i + 2], t[i]]]) { const ida = x * nv + y, volta = y * nv + x; if (arestas.get(volta)) { const r = arestas.get(volta)! - 1; if (r) arestas.set(volta, r); else arestas.delete(volta); } else arestas.set(ida, (arestas.get(ida) ?? 0) + 1); }
  }
  const tem = t.length > 0;
  return { triangulos: t.length / 3, volumeMm3: vol, caixa: tem ? [max[0] - min[0], max[1] - min[1], max[2] - min[2]] : [0, 0, 0], fechada: tem && arestas.size === 0 };
}

export const TIPO_STL = "model/stl";
/** STL binário: 80 bytes de cabeçalho, quantos triângulos, e 50 bytes por triângulo (normal, três pontos, dois bytes vazios) */
export function stlBinario(malha: Malha, nome = "peca"): Uint8Array {
  const { vertices: v, triangulos: t } = malha, n = t.length / 3, buf = new ArrayBuffer(84 + n * 50), dv = new DataView(buf), bytes = new Uint8Array(buf);
  const cab = `Zaeon ${String(nome).replace(/[^\x20-\x7e]/g, "").slice(0, 60)}`.replace(/^solid/i, "peca"); for (let i = 0; i < cab.length && i < 80; i++) bytes[i] = cab.charCodeAt(i);
  dv.setUint32(80, n, true);
  for (let i = 0, o = 84; i < n; i++, o += 50) {
    const a = t[i * 3] * 3, b = t[i * 3 + 1] * 3, c = t[i * 3 + 2] * 3, ux = v[b] - v[a], uy = v[b + 1] - v[a + 1], uz = v[b + 2] - v[a + 2], wx = v[c] - v[a], wy = v[c + 1] - v[a + 1], wz = v[c + 2] - v[a + 2];
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    dv.setFloat32(o, nx, true); dv.setFloat32(o + 4, ny, true); dv.setFloat32(o + 8, nz, true);
    for (const [q, base] of [[a, 12], [b, 24], [c, 36]] as const) { dv.setFloat32(o + base, v[q], true); dv.setFloat32(o + base + 4, v[q + 1], true); dv.setFloat32(o + base + 8, v[q + 2], true); }
  }
  return bytes;
}

export type Face = { pontos: [number, number, number, number, number, number]; luz: number };
/** a malha vista de cima e de lado (isométrica), do fundo para a frente, com a luz de cada face: o que a prévia pinta */
export function vistaIsometrica(malha: Malha, giro = Math.PI / 5, queda = Math.PI / 5): Face[] {
  const { vertices: v, triangulos: t } = malha, cg = Math.cos(giro), sg = Math.sin(giro), cq = Math.cos(queda), sq = Math.sin(queda);
  const tela = new Float32Array(v.length);
  for (let i = 0; i < v.length; i += 3) { const x = v[i] * cg - v[i + 1] * sg, y = v[i] * sg + v[i + 1] * cg, z = v[i + 2]; tela[i] = x; tela[i + 1] = -(z * cq - y * sq); tela[i + 2] = y * cq + z * sq; }
  const faces: (Face & { fundo: number })[] = [];
  for (let i = 0; i < t.length; i += 3) {
    const a = t[i] * 3, b = t[i + 1] * 3, c = t[i + 2] * 3;
    const ux = tela[b] - tela[a], uy = tela[b + 1] - tela[a + 1], uz = tela[b + 2] - tela[a + 2], wx = tela[c] - tela[a], wy = tela[c + 1] - tela[a + 1], wz = tela[c + 2] - tela[a + 2];
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, l = Math.hypot(nx, ny, nz) || 1;
    if (nz / l > 0.02) continue; // de costas para quem olha
    faces.push({ pontos: [tela[a], tela[a + 1], tela[b], tela[b + 1], tela[c], tela[c + 1]], luz: Math.max(0.18, Math.min(1, 0.35 + 0.65 * ((-nz * 0.75 - ny * 0.5 - nx * 0.43) / l))), fundo: tela[a + 2] + tela[b + 2] + tela[c + 2] });
  }
  return faces.sort((x, y) => y.fundo - x.fundo).map(({ pontos, luz }) => ({ pontos, luz }));
}
