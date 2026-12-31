// Peixe ósseo em 3D, em três camadas (fator `camada`):
//   1 = o animal por fora, nadando devagar (a arte inicial)
//   2 = por fora, com os nomes das partes
//   3 = corpo translúcido, com os órgãos e os nomes
import { film, useFactors, useFrame } from "raea";
import { For, Show } from "solid-js";
import * as THREE from "three/webgpu";

export const W = 1280,
  H = 960,
  FPS = 30;
const TAU = Math.PI * 2;
const mistura = (a: number, b: number, t: number) => a + (b - a) * t;
const rampa = (x: number, a: number, b: number) => Math.min(1, Math.max(0, (x - a) / (b - a)));
const suave = (t: number) => t * t * (3 - 2 * t);

// ── o corpo: uma meia-altura para cada ponto do comprimento (0 = focinho, 1 = base da cauda)
const PERFIL: [number, number][] = [
  [0, 0.004],
  [0.03, 0.17],
  [0.1, 0.36],
  [0.22, 0.54],
  [0.38, 0.64],
  [0.55, 0.6],
  [0.72, 0.43],
  [0.88, 0.21],
  [0.97, 0.14],
  [1, 0.13],
];
const TABELA = new THREE.CatmullRomCurve3(PERFIL.map(([u, h]) => new THREE.Vector3(u, h, 0))).getPoints(400);
export const alt = (u: number) => {
  const c = Math.min(1, Math.max(0, u));
  for (let i = 1; i < TABELA.length; i++)
    if (TABELA[i].x >= c) {
      const a = TABELA[i - 1],
        b = TABELA[i];
      return Math.max(0.004, mistura(a.y, b.y, (c - a.x) / Math.max(1e-6, b.x - a.x)));
    }
  return TABELA[TABELA.length - 1].y;
};
export const xEm = (u: number) => 2 - 4 * u;
export const meio = (u: number) => 0.035 * Math.sin(Math.PI * u);
export const larg = (u: number) => alt(u) * mistura(0.82, 0.46, suave(rampa(u, 0, 0.22))) * mistura(1, 0.7, rampa(u, 0.6, 1));
/** um ponto da pele: u ao longo do corpo, ângulo em volta (0 = flanco de cá, 90° = dorso) */
export const pele = (u: number, ang: number, k = 1) =>
  new THREE.Vector3(
    xEm(u),
    meio(u) + k * alt(u) * Math.sin(ang),
    k * larg(u) * Math.cos(ang) * (1 - 0.14 * Math.sin(ang)),
  );
/** um ponto de dentro: fy de -1 (ventre) a 1 (dorso), fz de -1 a 1 (um lado ao outro) */
export const dentro = (u: number, fy: number, fz = 0) => new THREE.Vector3(xEm(u), meio(u) + fy * alt(u), fz * larg(u));

const DORSO = new THREE.Color("#2c4a57"),
  FLANCO = new THREE.Color("#9fb7b4"),
  VENTRE = new THREE.Color("#f1efe2"),
  OURO = new THREE.Color("#c9b071");

function corpo() {
  const N = 96,
    M = 48,
    pos: number[] = [],
    cor: number[] = [],
    idx: number[] = [];
  for (let i = 0; i <= N + 1; i++) {
    const u = Math.min(1, i / N),
      fecha = i === N + 1;
    for (let j = 0; j <= M; j++) {
      const ang = (j / M) * TAU,
        s = Math.sin(ang),
        p = pele(u, ang, fecha ? 0.02 : 1);
      if (fecha) p.x -= 0.05;
      pos.push(p.x, p.y, p.z);
      // contrassombreado: dorso escuro, flanco prateado com um fio dourado, ventre claro
      const c = FLANCO.clone();
      if (s > 0) c.lerp(DORSO, Math.pow(s, 0.75));
      else c.lerp(VENTRE, Math.pow(-s, 0.55));
      c.lerp(OURO, 0.35 * Math.exp(-Math.pow((s - 0.12) / 0.16, 2)));
      // faixas verticais no dorso, que somem no flanco
      const faixa = suave(rampa(Math.sin(u * TAU * 6.5 + 0.6), 0.15, 0.75)) * rampa(s, -0.15, 0.55) * rampa(u, 0.2, 0.3);
      c.multiplyScalar(1 - 0.26 * faixa);
      // focinho um pouco mais escuro
      c.multiplyScalar(mistura(0.8, 1, rampa(u, 0, 0.12)));
      cor.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i <= N; i++)
    for (let j = 0; j < M; j++) {
      const a = i * (M + 1) + j,
        b = a + M + 1;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(cor, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ── nadadeiras: chapas finas, com os raios riscados por cima
export type Nadadeira = { chapa: THREE.BufferGeometry; raios: THREE.BufferGeometry };
function ímpar(u0: number, u1: number, lado: 1 | -1, altura: (s: number) => number, tomba: number): Nadadeira {
  const K = 40,
    base: THREE.Vector2[] = [],
    ponta: THREE.Vector2[] = [];
  for (let k = 0; k <= K; k++) {
    const s = k / K,
      u = mistura(u0, u1, s),
      y0 = meio(u) + lado * (alt(u) - 0.05),
      hh = altura(s);
    base.push(new THREE.Vector2(xEm(u), y0));
    ponta.push(new THREE.Vector2(xEm(u) - tomba * hh, meio(u) + lado * (alt(u) + hh)));
  }
  const forma = new THREE.Shape([...base, ...ponta.slice().reverse()]);
  const linhas: number[] = [];
  for (let k = 1; k < K; k += 2) linhas.push(base[k].x, base[k].y, 0.004, ponta[k].x, ponta[k].y, 0.004, base[k].x, base[k].y, -0.004, ponta[k].x, ponta[k].y, -0.004);
  const raios = new THREE.BufferGeometry();
  raios.setAttribute("position", new THREE.Float32BufferAttribute(linhas, 3));
  return { chapa: new THREE.ShapeGeometry(forma, 8), raios };
}
function leque(forma: THREE.Shape, origem: [number, number], n: number): Nadadeira {
  const borda = forma.getSpacedPoints(n * 3),
    linhas: number[] = [];
  for (let k = 0; k < borda.length; k += 3) {
    const p = borda[k];
    if (Math.hypot(p.x - origem[0], p.y - origem[1]) < 0.18) continue;
    for (const z of [0.004, -0.004]) linhas.push(mistura(origem[0], p.x, 0.12), mistura(origem[1], p.y, 0.12), z, p.x, p.y, z);
  }
  const raios = new THREE.BufferGeometry();
  raios.setAttribute("position", new THREE.Float32BufferAttribute(linhas, 3));
  return { chapa: new THREE.ShapeGeometry(forma, 16), raios };
}
export const DORSAL = ímpar(
  0.29,
  0.8,
  1,
  (s) => 0.36 * Math.pow(Math.sin(Math.PI * Math.pow(s, 0.8)), 0.5) + (s < 0.6 ? 0.05 * Math.abs(Math.sin(s * Math.PI * 13)) : 0),
  0.35,
);
export const ANAL = ímpar(0.63, 0.85, -1, (s) => 0.3 * Math.pow(Math.sin(Math.PI * Math.pow(s, 0.7)), 0.6), 0.5);
export const CAUDAL = leque(
  new THREE.Shape()
    .moveTo(-1.88, 0.15)
    .quadraticCurveTo(-2.4, 0.3, -3.02, 0.82)
    .quadraticCurveTo(-2.8, 0.36, -2.64, 0.03)
    .quadraticCurveTo(-2.8, -0.3, -3.02, -0.76)
    .quadraticCurveTo(-2.4, -0.24, -1.88, -0.09),
  [-1.85, 0.03],
  26,
);
export const PEITORAL = leque(
  new THREE.Shape().moveTo(0, 0.07).quadraticCurveTo(-0.42, 0.32, -0.84, 0.1).quadraticCurveTo(-0.76, -0.08, -0.62, -0.22).quadraticCurveTo(-0.3, -0.13, 0, -0.07),
  [0, 0],
  14,
);
export const PELVICA = leque(
  new THREE.Shape().moveTo(0, 0.05).quadraticCurveTo(-0.25, 0.16, -0.5, 0.04).quadraticCurveTo(-0.42, -0.1, -0.3, -0.16).quadraticCurveTo(-0.14, -0.1, 0, -0.05),
  [0, 0],
  9,
);

const tubo = (pontos: THREE.Vector3[], raio: number, voltas = 80) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pontos), voltas, raio, 10, false);
const arco = (u: number, a0: number, a1: number, lado: 1 | -1, curva = 0.03, k = 1.012) =>
  Array.from({ length: 14 }, (_, i) => {
    const t = i / 13,
      ang = mistura(a0, a1, t),
      p = pele(u + curva * Math.sin(Math.PI * t), ang, k);
    p.z *= lado;
    return p;
  });
export const OPERCULO = [1, -1].map((l) => tubo(arco(0.215, -1.15, 1.15, l as 1 | -1), 0.012));
export const LATERAL = [1, -1].map((l) =>
  tubo(
    Array.from({ length: 24 }, (_, i) => {
      const u = mistura(0.25, 0.97, i / 23),
        p = pele(u, mistura(0.42, 0.05, suave(rampa(u, 0.25, 0.8))), 1.006);
      p.z *= l;
      return p;
    }),
    0.007,
  ),
);
export const BOCA = [1, -1].map((l) =>
  tubo(
    [pele(0.002, -0.2, 1.02), pele(0.02, -0.25, 1.02), pele(0.05, -0.35, 1.02)].map((p) => {
      p.z *= l;
      return p;
    }),
    0.008,
    12,
  ),
);

// ── os órgãos (camada 3)
const espinha = Array.from({ length: 17 }, (_, i) => {
  const u = mistura(0.2, 1, i / 16);
  return dentro(u, 0.5 * (1 - suave(rampa(u, 0.45, 1))));
});
export const COLUNA = tubo(espinha, 0.026, 120);
export const ESPINHOS = (() => {
  const l: number[] = [];
  for (let u = 0.24; u < 0.96; u += 0.022) {
    const c = dentro(u, 0.5 * (1 - suave(rampa(u, 0.45, 1))));
    l.push(c.x, c.y, 0, c.x - 0.07, meio(u) + alt(u) * 0.9, 0); // neurais, para o dorso
    const ventre = u < 0.6 ? -0.55 : -0.85;
    l.push(c.x, c.y, 0, c.x - 0.09, meio(u) + alt(u) * ventre, 0); // costelas e hemais
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(l, 3));
  return g;
})();
export const INTESTINO = tubo([dentro(0.47, -0.18), dentro(0.545, -0.42), dentro(0.49, -0.58), dentro(0.56, -0.7), dentro(0.63, -0.9)], 0.034, 60);
type Bola = { em: THREE.Vector3; escala: [number, number, number]; cor: string; brilho?: number; gira?: number };
export const ORGAOS: Bola[] = [
  { em: dentro(0.15, 0.56), escala: [0.14, 0.075, 0.07], cor: "#e3b5ae" }, // cérebro
  { em: dentro(0.265, -0.64), escala: [0.075, 0.075, 0.06], cor: "#8f1d1d" }, // coração
  { em: dentro(0.33, -0.28), escala: [0.2, 0.17, 0.12], cor: "#8a4a2b" }, // fígado
  { em: dentro(0.415, -0.2), escala: [0.24, 0.13, 0.1], cor: "#e7a39d", gira: -0.25 }, // estômago
  { em: dentro(0.5, 0.17), escala: [0.6, 0.125, 0.1], cor: "#f3f6f8", brilho: 0.15 }, // bexiga natatória
  { em: dentro(0.5, 0.385), escala: [0.5, 0.04, 0.05], cor: "#7b2d26" }, // rim
  ...[0.165, 0.185, 0.205, 0.225].map((u) => ({ em: dentro(u, -0.12), escala: [0.016, 0.56 * alt(u), 0.72 * larg(u)] as [number, number, number], cor: "#d8463e" })), // brânquias
];

// ── os nomes: cada um aponta para um ponto do peixe, projetado pela mesma câmera da cena
export const CAMERA_DE_LADO = { de: [0.15, 0.25, 9.3] as [number, number, number], para: [-0.5, 0.02, 0] as [number, number, number] };
const lente = new THREE.PerspectiveCamera(35, W / H, 0.1, 100);
lente.position.set(...CAMERA_DE_LADO.de);
lente.lookAt(...CAMERA_DE_LADO.para);
lente.updateMatrixWorld();
const naTela = (p: THREE.Vector3): [number, number] => {
  const v = p.clone().project(lente);
  return [(v.x * 0.5 + 0.5) * W, (1 - (v.y * 0.5 + 0.5)) * H];
};
type Nome = { texto: string; alvo: THREE.Vector3; x: number; y: number };
const FORA: Nome[] = [
  { texto: "boca", alvo: pele(0.03, -0.25), x: 1130, y: 250 },
  { texto: "olho", alvo: pele(0.095, 0.5), x: 1010, y: 180 },
  { texto: "opérculo", alvo: pele(0.235, 0.6, 1.02), x: 850, y: 130 },
  { texto: "nadadeira dorsal", alvo: new THREE.Vector3(xEm(0.52), meio(0.52) + alt(0.52) + 0.2, 0), x: 560, y: 110 },
  { texto: "linha lateral", alvo: pele(0.7, 0.1, 1.01), x: 300, y: 190 },
  { texto: "nadadeira caudal", alvo: new THREE.Vector3(-2.7, 0.45, 0), x: 170, y: 270 },
  { texto: "nadadeira anal", alvo: new THREE.Vector3(xEm(0.75), meio(0.75) - alt(0.75) - 0.16, 0), x: 330, y: 800 },
  { texto: "nadadeira pélvica", alvo: new THREE.Vector3(xEm(0.47), meio(0.47) - alt(0.47) - 0.1, 0.1), x: 640, y: 850 },
  { texto: "nadadeira peitoral", alvo: new THREE.Vector3(xEm(0.37), meio(0.37) - 0.22, 0.5), x: 960, y: 780 },
];
const DE_DENTRO: Nome[] = [
  { texto: "cérebro", alvo: ORGAOS[0].em, x: 1040, y: 170 },
  { texto: "brânquias", alvo: dentro(0.195, 0.15), x: 900, y: 110 },
  { texto: "rim", alvo: dentro(0.44, 0.385), x: 700, y: 100 },
  { texto: "bexiga natatória", alvo: dentro(0.55, 0.2), x: 480, y: 110 },
  { texto: "coluna vertebral", alvo: dentro(0.8, 0.12), x: 250, y: 190 },
  { texto: "intestino", alvo: dentro(0.56, -0.7), x: 400, y: 820 },
  { texto: "estômago", alvo: dentro(0.43, -0.3), x: 620, y: 860 },
  { texto: "fígado", alvo: dentro(0.33, -0.4), x: 810, y: 850 },
  { texto: "coração", alvo: ORGAOS[1].em, x: 1000, y: 780 },
];

function Nomes(props: { lista: Nome[] }) {
  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", inset: 0 }}>
        <For each={props.lista}>
          {(n) => {
            const [ax, ay] = naTela(n.alvo);
            return (
              <>
                <path d={`M${n.x} ${n.y}L${ax} ${ay}`} stroke="#17323d" stroke-width={2} stroke-opacity={0.55} fill="none" />
                <circle cx={ax} cy={ay} r={6} fill="#ffffff" stroke="#17323d" stroke-width={2.5} />
              </>
            );
          }}
        </For>
      </svg>
      <For each={props.lista}>
        {(n) => (
          <div
            style={{
              position: "absolute",
              left: `${n.x - 220}px`,
              width: "440px",
              ...(n.y < H / 2 ? { bottom: `${H - n.y}px` } : { top: `${n.y}px` }),
              display: "flex",
              "justify-content": "center",
            }}
          >
            <div
              style={{
              padding: "6px 14px",
              "border-radius": "999px",
              background: "rgba(255,255,255,.86)",
              color: "#17323d",
              "font-size": "25px",
              "font-weight": 600,
              "white-space": "nowrap",
            }}
          >
              {n.texto}
            </div>
          </div>
        )}
      </For>
    </>
  );
}

export const CORPO = corpo();
function Peixe(props: { aberto: boolean }) {
  const chapa = () => (
    <meshStandardMaterial color="#d2b66a" roughness={0.6} side={THREE.DoubleSide} transparent opacity={props.aberto ? 0.35 : 0.82} depthWrite={false} />
  );
  const risco = () => <lineBasicMaterial color="#6b5320" transparent opacity={props.aberto ? 0.25 : 0.55} />;
  const par = (g: Nadadeira, em: THREE.Vector3, abre: number, desce: number) => (
    <For each={[1, -1]}>
      {(lado) => (
        <group position={[em.x, em.y, em.z * lado]} rotation={[0, abre * lado, desce]}>
          <mesh geometry={g.chapa}>{chapa()}</mesh>
          <lineSegments geometry={g.raios}>{risco()}</lineSegments>
        </group>
      )}
    </For>
  );
  return (
    <>
      <mesh geometry={CORPO} renderOrder={2}>
        <meshStandardMaterial
          vertexColors
          roughness={0.5}
          metalness={0.12}
          side={THREE.DoubleSide}
          transparent={props.aberto}
          opacity={props.aberto ? 0.2 : 1}
          depthWrite={!props.aberto}
        />
      </mesh>
      <For each={[DORSAL, ANAL, CAUDAL]}>
        {(g) => (
          <>
            <mesh geometry={g.chapa}>{chapa()}</mesh>
            <lineSegments geometry={g.raios}>{risco()}</lineSegments>
          </>
        )}
      </For>
      {par(PEITORAL, pele(0.265, -0.45, 0.98), 0.5, -0.2)}
      {par(PELVICA, pele(0.42, -1.2, 0.97), 0.3, 0.55)}
      <For each={[...OPERCULO, ...LATERAL, ...BOCA]}>
        {(g) => (
          <mesh geometry={g}>
            <meshStandardMaterial color="#1f333c" roughness={0.7} transparent opacity={props.aberto ? 0.35 : 0.8} />
          </mesh>
        )}
      </For>
      <For each={[1, -1]}>
        {(lado) => {
          const o = pele(0.095, 0.5, 0.97);
          return (
            <group position={[o.x, o.y, o.z * lado]}>
              <mesh scale={[0.1, 0.1, 0.05]}>
                <sphereGeometry args={[1, 28, 20]} />
                <meshStandardMaterial color="#d9b23a" roughness={0.25} metalness={0.3} />
              </mesh>
              <mesh position={[0.004, 0, 0.03 * lado]} scale={[0.052, 0.052, 0.03]}>
                <sphereGeometry args={[1, 24, 16]} />
                <meshStandardMaterial color="#0c1114" roughness={0.1} />
              </mesh>
            </group>
          );
        }}
      </For>
      <Show when={props.aberto}>
        <mesh geometry={COLUNA}>
          <meshStandardMaterial color="#f3efe2" roughness={0.6} />
        </mesh>
        <lineSegments geometry={ESPINHOS}>
          <lineBasicMaterial color="#f3efe2" transparent opacity={0.75} />
        </lineSegments>
        <mesh geometry={INTESTINO}>
          <meshStandardMaterial color="#d8b08a" roughness={0.55} />
        </mesh>
        <For each={ORGAOS}>
          {(o) => (
            <mesh position={[o.em.x, o.em.y, o.em.z]} scale={o.escala} rotation={[0, 0, o.gira ?? 0]}>
              <sphereGeometry args={[1, 32, 24]} />
              <meshStandardMaterial color={o.cor} roughness={o.brilho ? 0.2 : 0.5} metalness={o.brilho ?? 0} />
            </mesh>
          )}
        </For>
      </Show>
    </>
  );
}

function Cena() {
  const f = useFrame(),
    t = () => f() / FPS,
    camada = Number(useFactors().camada ?? 1),
    parado = camada > 1,
    // na arte inicial a câmera passeia devagar em volta e o peixe balança de leve
    volta = () => (parado ? 0 : 0.42 + 0.22 * Math.sin(t() * 0.7)),
    de = (): [number, number, number] =>
      parado ? CAMERA_DE_LADO.de : [7.4 * Math.sin(volta()) - 0.3, 0.9 + 0.3 * Math.sin(t() * 0.5), 7.4 * Math.cos(volta())];
  return (
    <>
      <div style={{ position: "absolute", inset: 0, background: "radial-gradient(120% 90% at 50% 20%, #eaf6f8 0%, #c5e3ec 55%, #9ccbd9 100%)" }} />
      <perspectiveCamera args={[35]} position={de()} lookAt={CAMERA_DE_LADO.para} />
      <hemisphereLight args={["#ffffff", "#6fa3b5", 1.7]} />
      <directionalLight position={[2.5, 6, 6]} intensity={2.6} />
      <directionalLight position={[-4, -1, 3]} intensity={0.6} color="#bfe6f2" />
      <group rotation={[0, parado ? 0 : 0.05 * Math.sin(t() * 2.2), parado ? 0 : 0.02 * Math.sin(t() * 1.1)]} position={[0, parado ? 0 : 0.05 * Math.sin(t() * 1.3), 0]}>
        <Peixe aberto={camada === 3} />
      </group>
      <Show when={camada === 2}>
        <Nomes lista={FORA} />
      </Show>
      <Show when={camada === 3}>
        <Nomes lista={DE_DENTRO} />
      </Show>
    </>
  );
}

export default film({ width: W, height: H, fps: FPS, frames: 6 * FPS, view: Cena });
