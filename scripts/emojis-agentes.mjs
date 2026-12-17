// #981 — gera as figurinhas (emojis) dos agentes a partir das caras que já estão em public/avatars/<agente>/.
// Roda uma vez só, à mão, e as figurinhas geradas vão para o repositório:
//   node scripts/emojis-agentes.mjs
// Passos de cada figurinha:
//   1. tira o fundo em degradê (cor de fundo de cada linha, tirada das bordas; preenche a partir das bordas);
//   2. guarda só a maior peça (o boneco) e suaviza a borda sem deixar a cor do fundo (sem halo);
//   3. recorta o rosto, arredonda os ombros e põe o contorno branco de figurinha com uma sombra leve;
//   4. salva com fundo transparente em dois tamanhos:
//      - public/emojis/agentes/<agente>-<cara>.webp — 96×96, só o rosto (as mensagens antigas da #981, com o código no texto);
//      - public/emojis/agentes/grande/<agente>-<cara>.webp — 192×192, rosto e ombros, contorno mais grosso (#983: a figurinha
//        mandada sozinha, grande e sem balão).
import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";

const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const SAIDA = path.join(RAIZ, "public", "emojis", "agentes");
const N = 512; // tamanho de trabalho
// os dois tamanhos: o quadrado recortado da imagem de 512, o tamanho final e o contorno branco (px no tamanho final)
const TAMANHOS = [
  { pasta: SAIDA, corte: { left: 76, top: 14, width: 360, height: 360 }, S: 96, BORDA: 4 },
  { pasta: path.join(SAIDA, "grande"), corte: { left: 56, top: 6, width: 400, height: 400 }, S: 192, BORDA: 7 },
];

// mesma lista de lib/mensagens/emojisAgentes.ts
const AGENTES = ["aura", "nina", "caio", "teo", "zaeon"];
const CARAS = [["adorei", "happy"], ["nao-entendi", "confused"], ["pensando", "think"], ["mandou-bem", "smile"]];
const EXTRAS = [["zaeon", "brava", "angry"]];

async function lerRGBA(arquivo, w = N, h = N) {
  const { data } = await sharp(arquivo).resize(w, h).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return new Uint8ClampedArray(data);
}

/** 1 e 2: tira o fundo e devolve 512×512 RGBA */
function recortar(p, limiar) {
  const bg = [];
  for (let y = 0; y < N; y++) {
    let r = 0, g = 0, b = 0, n = 0;
    for (const x of [0, 1, 2, 3, 4, N - 5, N - 4, N - 3, N - 2, N - 1]) { const i = (y * N + x) * 4; r += p[i]; g += p[i + 1]; b += p[i + 2]; n++; }
    bg.push([r / n, g / n, b / n]);
  }
  const dist = (k, y) => { const i = k * 4, [a, b, c] = bg[y]; return Math.hypot(p[i] - a, p[i + 1] - b, p[i + 2] - c); };
  const vizinho = (a, b) => Math.hypot(p[a * 4] - p[b * 4], p[a * 4 + 1] - p[b * 4 + 1], p[a * 4 + 2] - p[b * 4 + 2]);
  const fundo = new Uint8Array(N * N), fila = [];
  const empurra = (x, y, de) => {
    const k = y * N + x; if (fundo[k]) return;
    const d = dist(k, y);
    if (d < limiar || (de !== undefined && vizinho(k, de) < 4 && d < (limiar < 20 ? 22 : 120))) { fundo[k] = 1; fila.push(k); }
  };
  for (let x = 0; x < N; x++) empurra(x, 0);
  for (let y = 0; y < N; y++) { empurra(0, y); empurra(N - 1, y); }
  const viz = (k) => { const x = k % N, y = (k / N) | 0; return [x > 0 ? k - 1 : -1, x < N - 1 ? k + 1 : -1, y > 0 ? k - N : -1, y < N - 1 ? k + N : -1]; };
  while (fila.length) { const k = fila.pop(), x = k % N, y = (k / N) | 0; for (const v of viz(k)) if (v >= 0) empurra(v % N, (v / N) | 0, k); void x; void y; }

  // só a maior peça (o boneco); pedacinhos soltos viram fundo
  const lab = new Int32Array(N * N); const tam = [0]; let id = 0;
  for (let s = 0; s < N * N; s++) {
    if (fundo[s] || lab[s]) continue;
    id++; let n = 0; const q = [s]; lab[s] = id;
    while (q.length) { const k = q.pop(); n++; for (const v of viz(k)) if (v >= 0 && !fundo[v] && !lab[v]) { lab[v] = id; q.push(v); } }
    tam.push(n);
  }
  let maior = 0; for (let i = 1; i < tam.length; i++) if (tam[i] > tam[maior]) maior = i;
  for (let k = 0; k < N * N; k++) if (!fundo[k] && lab[k] !== maior) fundo[k] = 1;

  // faixa de até 5px junto ao fundo: transparência suave e sem a cor do fundo
  const passo = new Uint8Array(N * N).fill(255); let frente = [];
  for (let k = 0; k < N * N; k++) if (fundo[k]) { passo[k] = 0; frente.push(k); }
  for (let s = 1; s <= 5; s++) { const nx = []; for (const k of frente) for (const v of viz(k)) if (v >= 0 && passo[v] === 255) { passo[v] = s; nx.push(v); } frente = nx; }
  for (let k = 0; k < N * N; k++) {
    const i = k * 4, y = (k / N) | 0;
    if (fundo[k]) { p[i + 3] = 0; continue; }
    if (passo[k] === 255) continue;
    let al = Math.min(1, Math.max(0, (dist(k, y) - limiar) / (limiar < 20 ? 60 : 110)));
    if (passo[k] >= 4) al = Math.max(al, 0.6);
    if (al < 0.08) { p[i + 3] = 0; continue; }
    const [a, b, c] = bg[y];
    p[i] = (p[i] - (1 - al) * a) / al; p[i + 1] = (p[i + 1] - (1 - al) * b) / al; p[i + 2] = (p[i + 2] - (1 - al) * c) / al;
    p[i + 3] = Math.round(al * 255);
  }
  return p;
}

/** 3: rosto recortado, ombros arredondados, contorno branco e sombra — S×S RGBA */
async function figurinha(p, { corte, S, BORDA }) {
  const pad = BORDA + 2, T = S - 2 * pad;
  // o rosto (ou rosto e ombros): o quadrado `corte` da imagem de 512
  const rosto = new Uint8ClampedArray(
    await sharp(Buffer.from(p.buffer), { raw: { width: N, height: N, channels: 4 } })
      .extract(corte).resize(T, T).raw().toBuffer(),
  );
  // ombros arredondados: os dois cantos de baixo viram curva (raio 42%)
  const r = T * 0.42;
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    if (y <= T - r || (x >= r && x <= T - r)) continue;
    const cx = x < r ? r : T - r, cy = T - r;
    if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) > r) rosto[(y * T + x) * 4 + 3] = 0;
  }
  // máscara do boneco no quadro final
  const m = new Uint8Array(S * S);
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) if (rosto[(y * T + x) * 4 + 3] > 110) m[(y + pad) * S + (x + pad)] = 1;
  const engorda = (raio) => {
    const out = new Uint8Array(S * S); const r2 = raio * raio;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      if (!m[y * S + x]) continue;
      for (let dy = -Math.ceil(raio); dy <= Math.ceil(raio); dy++) for (let dx = -Math.ceil(raio); dx <= Math.ceil(raio); dx++) {
        if (dx * dx + dy * dy > r2) continue; const xx = x + dx, yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < S && yy < S) out[yy * S + xx] = 1;
      }
    }
    return out;
  };
  const branco = engorda(BORDA), sombra = engorda(BORDA + 1);
  const o = new Uint8ClampedArray(S * S * 4);
  for (let k = 0; k < S * S; k++) {
    const i = k * 4;
    if (sombra[k]) { o[i] = 15; o[i + 1] = 23; o[i + 2] = 42; o[i + 3] = 56; } // sombra leve (slate-900 a 22%)
    if (branco[k]) { o[i] = 255; o[i + 1] = 255; o[i + 2] = 255; o[i + 3] = 255; }
  }
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const j = (y * T + x) * 4, a = rosto[j + 3] / 255; if (!a) continue;
    const i = ((y + pad) * S + (x + pad)) * 4, b = o[i + 3] / 255, al = a + b * (1 - a);
    for (let c = 0; c < 3; c++) o[i + c] = (rosto[j + c] * a + o[i + c] * b * (1 - a)) / al;
    o[i + 3] = Math.round(al * 255);
  }
  return o;
}

async function gerar(agente, cara, origem) {
  const p = await lerRGBA(path.join(RAIZ, "public", "avatars", agente, `${origem}.webp`));
  const sem = recortar(p, agente === "nina" ? 14 : 40);
  const feitos = [];
  for (const t of TAMANHOS) {
    const o = await figurinha(new Uint8ClampedArray(sem), t);
    const destino = path.join(t.pasta, `${agente}-${cara}.webp`);
    await sharp(Buffer.from(o.buffer), { raw: { width: t.S, height: t.S, channels: 4 } }).webp({ quality: 90, alphaQuality: 100, effort: 6 }).toFile(destino);
    feitos.push(destino);
  }
  return feitos;
}

for (const t of TAMANHOS) fs.mkdirSync(t.pasta, { recursive: true });
const feitos = [];
for (const a of AGENTES) for (const [cara, origem] of CARAS) feitos.push(...(await gerar(a, cara, origem)));
for (const [a, cara, origem] of EXTRAS) feitos.push(...(await gerar(a, cara, origem)));
let total = 0;
for (const f of feitos) total += fs.statSync(f).size;
console.log(`${feitos.length} arquivos em ${path.relative(RAIZ, SAIDA)} (96px e grande/192px; ${(total / 1024).toFixed(1)} KB no total)`);
