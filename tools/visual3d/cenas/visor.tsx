// O VISOR: uma cena só, que desenha qualquer descrição escrita pelo gerador de estudos (lib/visual3d/cena.ts).
// A descrição chega por mensagem da página da Zaeon ({ zaeon: "visual", cena }); aqui não há texto nem botão:
// só o 3D, o giro por arrasto e o toque nas partes. É um "jogo" do raea (cena sem duração).
// Para conferir sem navegador: raea render visor.tsx saida.png --at 0:01 --in film=yes[,vista=<id>,sel=<id>] desenha a
// descrição de ./visor-exemplo.ts.
import { film, game, onFrame, useFactors, usePointer } from "raea";
import { createMemo, createSignal, For, Show } from "solid-js";
import * as THREE from "three/webgpu";
import { EXEMPLO } from "./visor-exemplo";

const W = 1600,
  H = 1000;
const ACESO = "#ffb300";
const GRAU = Math.PI / 180;

const fora = globalThis as any;
const ouvir = (fn: (m: any) => void) => {
  if (typeof fora.addEventListener === "function") fora.addEventListener("message", (e: any) => e?.data?.zaeon === "visual" && fn(e.data));
};
const avisar = (m: Record<string, unknown>) => {
  try {
    if (fora.parent && fora.parent !== fora) fora.parent.postMessage({ zaeon: "visual", ...m }, "*");
  } catch {
    /* sem página em volta */
  }
};

// o fundo é preto (emenda com a página em volta); atrás do objeto, um clarão que morre em preto nas bordas
const CLARAO = (() => {
  const g = new THREE.RingGeometry(0.001, 11, 64, 14),
    p = g.getAttribute("position"),
    cor: number[] = [],
    meio = new THREE.Color("#1d4a66"),
    borda = new THREE.Color("#000000");
  for (let i = 0; i < p.count; i++) {
    const t = Math.min(1, Math.hypot(p.getX(i), p.getY(i)) / 11),
      c = meio.clone().lerp(borda, 1 - Math.pow(1 - t, 2.4));
    cor.push(c.r, c.g, c.b);
  }
  g.setAttribute("color", new THREE.Float32BufferAttribute(cor, 3));
  return g;
})();

type Forma = { tipo: string; em: number[]; gira: number[]; tam: number[]; pontos: number[][]; cor: string; brilho: number; espelha: boolean };
type Peca = { parte: string; camada: number; g: THREE.BufferGeometry; em: number[]; gira: number[]; escala: number[]; cor: string; brilho: number; lado: number };

// a forma descrita vira geometria; o que não der para montar fica de fora (a página já conferiu, isto é só o cinto)
function geometria(f: Forma): { g: THREE.BufferGeometry; escala: number[] } | null {
  try {
    const t = f.tam ?? [];
    switch (f.tipo) {
      case "esfera":
        return { g: new THREE.SphereGeometry(1, 36, 24), escala: [t[0], t[1], t[2]] };
      case "caixa":
        return { g: new THREE.BoxGeometry(1, 1, 1), escala: [t[0], t[1], t[2]] };
      case "cilindro":
        return { g: new THREE.CylinderGeometry(t[0], t[1], t[2], 40), escala: [1, 1, 1] };
      case "capsula":
        return { g: new THREE.CapsuleGeometry(t[0], t[1], 10, 28), escala: [1, 1, 1] };
      case "anel":
        return { g: new THREE.TorusGeometry(t[0], t[1], 18, 56), escala: [1, 1, 1] };
      case "torno":
        return { g: new THREE.LatheGeometry(f.pontos.map((p) => new THREE.Vector2(Math.max(0, p[0]), p[1])), 48), escala: [1, 1, 1] };
      case "placa": {
        const s = new THREE.Shape(f.pontos.map((p) => new THREE.Vector2(p[0], p[1])));
        const g = new THREE.ExtrudeGeometry(s, { depth: t[0], bevelEnabled: false, curveSegments: 8 });
        g.translate(0, 0, -t[0] / 2);
        return { g, escala: [1, 1, 1] };
      }
      case "tubo": {
        const c = new THREE.CatmullRomCurve3(f.pontos.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
        return { g: new THREE.TubeGeometry(c, Math.min(160, f.pontos.length * 12), t[0], 12, false), escala: [1, 1, 1] };
      }
    }
  } catch {
    /* forma que não fecha */
  }
  return null;
}

// monta as peças e acha o enquadramento: tudo é centrado e posto na mesma escala, seja a descrição em milímetros ou metros
function montar(cena: any): { pecas: Peca[]; centro: THREE.Vector3; escala: number; vistas: string[] } {
  const vistas: string[] = (cena?.vistas ?? []).map((v: any) => String(v.id));
  const pecas: Peca[] = [],
    caixa = new THREE.Box3();
  for (const p of cena?.partes ?? []) {
    const camada = Math.max(0, vistas.indexOf(String(p.vista)));
    for (const f of p.formas ?? []) {
      const m = geometria(f);
      if (!m) continue;
      for (const lado of f.espelha ? [1, -1] : [1]) {
        const peca: Peca = { parte: String(p.id), camada, g: m.g, em: f.em ?? [0, 0, 0], gira: (f.gira ?? [0, 0, 0]).map((x: number) => x * GRAU), escala: m.escala, cor: f.cor, brilho: f.brilho ?? 0, lado };
        pecas.push(peca);
        m.g.computeBoundingBox();
        const o = new THREE.Object3D();
        o.position.set(peca.em[0], peca.em[1], peca.em[2]);
        o.rotation.set(peca.gira[0], peca.gira[1], peca.gira[2]);
        o.scale.set(peca.escala[0], peca.escala[1], peca.escala[2]);
        const dono = new THREE.Object3D();
        dono.scale.set(1, 1, lado);
        dono.add(o);
        dono.updateMatrixWorld(true);
        caixa.union(m.g.boundingBox!.clone().applyMatrix4(o.matrixWorld));
      }
    }
  }
  const centro = new THREE.Vector3(),
    tamanho = new THREE.Vector3();
  if (pecas.length) {
    caixa.getCenter(centro);
    caixa.getSize(tamanho);
  }
  const maior = Math.max(tamanho.x, tamanho.y, tamanho.z, 0.001);
  return { pecas, centro, escala: 4.1 / maior, vistas };
}

function Visor(props: { sozinho?: boolean }) {
  const fatores = useFactors(),
    [cena, setCena] = createSignal<any>(props.sozinho ? EXEMPLO : null),
    [vista, setVista] = createSignal<string | null>(fatores.vista ?? null),
    [sel, setSel] = createSignal<string | null>(fatores.sel ?? null),
    [giro, setGiro] = createSignal(0.55),
    [sobe, setSobe] = createSignal(0.16),
    [raio, setRaio] = createSignal(8.4),
    ponteiro = usePointer();
  const montada = createMemo(() => montar(cena()));
  const camadaAtiva = () => Math.max(0, montada().vistas.indexOf(vista() ?? montada().vistas[0] ?? ""));
  ouvir((m) => {
    // o valor novo de um sinal só aparece depois que o motor aplica a mudança: a resposta usa o que chegou, não o sinal
    const nova = m.cena && typeof m.cena === "object" ? m.cena : null;
    if (nova) setCena(nova);
    if (typeof m.vista === "string") setVista(m.vista);
    if (m.sel === null || typeof m.sel === "string") setSel(m.sel);
    if (typeof m.zoom === "number") setRaio((r) => Math.min(15, Math.max(4.5, r - m.zoom * 1)));
    if (m.oi && (nova || cena())) avisar({ pronto: true });
  });
  let antes: { x: number; y: number } | null = null,
    mexeu = false;
  onFrame(() => {
    const p = ponteiro();
    if (p.down && !props.sozinho) {
      if (antes) {
        const dx = p.x - antes.x,
          dy = p.y - antes.y;
        if (Math.abs(dx) + Math.abs(dy) > 0.5) mexeu = true;
        setGiro((g) => g - dx * 0.007);
        setSobe((s) => Math.min(1.3, Math.max(-1.3, s + dy * 0.005)));
      }
      antes = { x: p.x, y: p.y };
    } else {
      antes = null;
      if (!mexeu && !props.sozinho) setGiro((g) => g + 0.0035);
    }
  });
  const olho = (): [number, number, number] => [raio() * Math.sin(giro()) * Math.cos(sobe()), raio() * Math.sin(sobe()), raio() * Math.cos(giro()) * Math.cos(sobe())];
  const atras = (): [number, number, number] => {
    const o = olho();
    return [-o[0] * 1.6, -o[1] * 1.6, -o[2] * 1.6];
  };
  const escolhe = (id: string) => {
    mexeu = true;
    const novo = sel() === id ? null : id;
    setSel(novo);
    avisar({ sel: novo });
  };
  return (
    <>
      <mesh geometry={CLARAO} position={atras()} lookAt={olho()} renderOrder={-1}>
        <meshBasicMaterial vertexColors depthWrite={false} />
      </mesh>
      <perspectiveCamera args={[35]} position={olho()} lookAt={[0, 0, 0]} />
      <hemisphereLight args={["#ffffff", "#3b6a80", 1.9]} />
      <directionalLight position={[2.5, 6, 6]} intensity={2.4} />
      <directionalLight position={[-4, -1, -5]} intensity={1.1} color="#dff3fa" />
      <group scale={montada().escala}>
        <group position={[-montada().centro.x, -montada().centro.y, -montada().centro.z]}>
          <For each={montada().pecas}>
            {(p) => (
              <group scale={[1, 1, p.lado]}>
                {/* camada de agora: inteira e tocável · camadas de fora: casca transparente · camadas de dentro: escondidas */}
                <Show when={p.camada === camadaAtiva()}>
                  <mesh geometry={p.g} position={p.em} rotation={p.gira} scale={p.escala} onClick={() => escolhe(p.parte)}>
                    <meshStandardMaterial
                      color={sel() === p.parte ? ACESO : p.cor}
                      emissive={sel() === p.parte ? ACESO : "#000000"}
                      emissiveIntensity={sel() === p.parte ? 0.35 : 0}
                      roughness={0.6 - p.brilho * 0.4}
                      metalness={p.brilho * 0.8}
                      side={THREE.DoubleSide}
                    />
                  </mesh>
                </Show>
                <Show when={p.camada < camadaAtiva()}>
                  <mesh geometry={p.g} position={p.em} rotation={p.gira} scale={p.escala} renderOrder={2}>
                    <meshStandardMaterial color={p.cor} roughness={0.6} side={THREE.DoubleSide} transparent opacity={0.14} depthWrite={false} />
                  </mesh>
                </Show>
              </group>
            )}
          </For>
        </group>
      </group>
    </>
  );
}

export default useFactors().film
  ? film({ width: W, height: H, fps: 60, frames: 120, view: () => <Visor sozinho /> })
  : game({ width: W, height: H, view: () => <Visor /> });
