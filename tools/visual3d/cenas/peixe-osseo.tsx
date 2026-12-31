// Peixe ósseo, vivo: arraste para girar e toque numa parte. A cena é SÓ o 3D: os botões, a lista das partes e os
// textos são da página da Zaeon (/visual/peixe-osseo), que conversa com a cena por mensagens.
// É um "jogo" do raea (cena sem duração). Com --in film=yes vira um filme curto, para conferir sem ninguém mexendo.
import { film, game, onFrame, useFactors, usePointer } from "raea";
import { createSignal, For, Show } from "solid-js";
import * as THREE from "three/webgpu";
import {
  ANAL,
  BOCA,
  CAUDAL,
  COLUNA,
  CORPO,
  DORSAL,
  ESPINHOS,
  INTESTINO,
  LATERAL,
  type Nadadeira,
  OPERCULO,
  ORGAOS,
  PEITORAL,
  PELVICA,
  pele,
} from "./peixe";

const W = 1600,
  H = 1000;

// Partes por fora: corpo, dorsal, caudal, anal, peitoral, pelvica, operculo, lateral, olho. Por dentro: os de DO_ORGAO,
// mais coluna e intestino. Os nomes e os textos de cada uma ficam na Zaeon (lib/visual3d/acervo.ts), não aqui.

// A conversa com a página em volta: ela manda { zaeon: "visual", vista?, sel?, zoom?, oi? } e a cena avisa { sel } quando
// alguém toca numa parte. vista = "fora" | "dentro". Fora do navegador (raea render/check) nada disso existe, e a cena segue sozinha.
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

const DO_ORGAO = ["cerebro", "coracao", "figado", "estomago", "bexiga", "rim", "branquias", "branquias", "branquias", "branquias"];
const ACESO = "#ffb300";
// o fundo é preto (emenda com a página da Zaeon em volta); atrás do peixe, um clarão que morre em preto nas bordas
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
const ALVO = new THREE.Vector3(-0.45, 0, 0);

function Vivo(props: { sozinho?: boolean }) {
  const fatores = useFactors(),
    [aberto, setAberto] = createSignal(fatores.dentro === "1"),
    [sel, setSel] = createSignal<string | null>(fatores.sel ?? null),
    [giro, setGiro] = createSignal(0.5),
    [sobe, setSobe] = createSignal(0.12),
    [raio, setRaio] = createSignal(7.4),
    ponteiro = usePointer();
  ouvir((m) => {
    if (m.vista === "fora" || m.vista === "dentro") setAberto(m.vista === "dentro");
    if (m.sel === null || typeof m.sel === "string") setSel(m.sel);
    if (typeof m.zoom === "number") setRaio((r) => Math.min(13, Math.max(5, r - m.zoom * 0.9)));
    if (m.oi) avisar({ pronto: true, vista: aberto() ? "dentro" : "fora", sel: sel() });
  });
  avisar({ pronto: true, vista: aberto() ? "dentro" : "fora", sel: sel() });
  let antes: { x: number; y: number } | null = null,
    mexeu = false;
  // uma vez por quadro: arrastar gira; sem ninguém mexendo, o peixe dá a volta devagar
  onFrame(() => {
    const p = ponteiro();
    if (p.down && !props.sozinho) {
      if (antes) {
        const dx = p.x - antes.x,
          dy = p.y - antes.y;
        if (Math.abs(dx) + Math.abs(dy) > 0.5) mexeu = true;
        setGiro((g) => g - dx * 0.007);
        setSobe((s) => Math.min(1.2, Math.max(-1.2, s + dy * 0.005)));
      }
      antes = { x: p.x, y: p.y };
    } else {
      antes = null;
      if (!mexeu) setGiro((g) => g + 0.0035);
    }
  });
  const olho = (): [number, number, number] => [
    ALVO.x + raio() * Math.sin(giro()) * Math.cos(sobe()),
    ALVO.y + raio() * Math.sin(sobe()),
    ALVO.z + raio() * Math.cos(giro()) * Math.cos(sobe()),
  ];
  const atras = (): [number, number, number] => {
    const o = olho();
    return [ALVO.x - (o[0] - ALVO.x) * 1.6, ALVO.y - (o[1] - ALVO.y) * 1.6, ALVO.z - (o[2] - ALVO.z) * 1.6];
  };
  const escolhe = (id: string) => {
    mexeu = true;
    const novo = sel() === id ? null : id;
    setSel(novo);
    avisar({ sel: novo });
  };
  const chapa = (id: string) => (
    <meshStandardMaterial
      color={sel() === id ? ACESO : "#d2b66a"}
      roughness={0.6}
      side={THREE.DoubleSide}
      transparent
      opacity={aberto() ? 0.3 : sel() === id ? 0.95 : 0.82}
      depthWrite={false}
    />
  );
  const risco = () => <lineBasicMaterial color="#6b5320" transparent opacity={aberto() ? 0.2 : 0.55} />;
  const nadadeira = (g: Nadadeira, id: string) => (
    <>
      <mesh geometry={g.chapa} onClick={() => !aberto() && escolhe(id)}>
        {chapa(id)}
      </mesh>
      <lineSegments geometry={g.raios}>{risco()}</lineSegments>
    </>
  );
  const par = (g: Nadadeira, id: string, em: THREE.Vector3, abre: number, desce: number) => (
    <For each={[1, -1]}>
      {(lado) => (
        <group position={[em.x, em.y, em.z * lado]} rotation={[0, abre * lado, desce]}>
          {nadadeira(g, id)}
        </group>
      )}
    </For>
  );
  const traco = (gs: THREE.BufferGeometry[], id: string, cor = "#1f333c") => (
    <For each={gs}>
      {(g) => (
        <mesh geometry={g} onClick={() => !aberto() && escolhe(id)}>
          <meshStandardMaterial
            color={sel() === id ? ACESO : cor}
            emissive={sel() === id ? ACESO : "#000000"}
            emissiveIntensity={0.5}
            roughness={0.7}
            transparent
            opacity={aberto() ? 0.3 : 0.85}
          />
        </mesh>
      )}
    </For>
  );
  const orgao = (id: string, cor: string, brilho = 0) => (
    <meshStandardMaterial
      color={cor}
      emissive={sel() === id ? ACESO : "#000000"}
      emissiveIntensity={sel() === id ? 0.55 : 0}
      roughness={brilho ? 0.2 : 0.5}
      metalness={brilho}
    />
  );
  return (
    <>
      {/* o clarão fica sempre atrás do peixe, de frente para a câmera */}
      <mesh geometry={CLARAO} position={atras()} lookAt={olho()} renderOrder={-1}>
        <meshBasicMaterial vertexColors depthWrite={false} />
      </mesh>
      <perspectiveCamera args={[35]} position={olho()} lookAt={[ALVO.x, ALVO.y, ALVO.z]} />
      <hemisphereLight args={["#ffffff", "#3b6a80", 1.9]} />
      <directionalLight position={[2.5, 6, 6]} intensity={2.4} />
      <directionalLight position={[-4, -1, -5]} intensity={1.1} color="#dff3fa" />

      <Show
        when={aberto()}
        fallback={
          <mesh geometry={CORPO} onClick={() => escolhe("corpo")}>
            <meshStandardMaterial vertexColors roughness={0.5} metalness={0.12} side={THREE.DoubleSide} emissive={sel() === "corpo" ? ACESO : "#000000"} emissiveIntensity={0.18} />
          </mesh>
        }
      >
        <mesh geometry={CORPO} renderOrder={2}>
          <meshStandardMaterial vertexColors roughness={0.5} metalness={0.12} side={THREE.DoubleSide} transparent opacity={0.18} depthWrite={false} />
        </mesh>
      </Show>
      {nadadeira(DORSAL, "dorsal")}
      {nadadeira(ANAL, "anal")}
      {nadadeira(CAUDAL, "caudal")}
      {par(PEITORAL, "peitoral", pele(0.265, -0.45, 0.98), 0.5, -0.2)}
      {par(PELVICA, "pelvica", pele(0.42, -1.2, 0.97), 0.3, 0.55)}
      {traco(OPERCULO, "operculo")}
      {traco(LATERAL, "lateral")}
      {traco(BOCA, "corpo")}
      <For each={[1, -1]}>
        {(lado) => {
          const o = pele(0.095, 0.5, 0.97);
          return (
            <group position={[o.x, o.y, o.z * lado]}>
              <mesh scale={[0.1, 0.1, 0.05]} onClick={() => !aberto() && escolhe("olho")}>
                <sphereGeometry args={[1, 28, 20]} />
                <meshStandardMaterial color="#d9b23a" emissive={sel() === "olho" ? ACESO : "#000000"} emissiveIntensity={0.6} roughness={0.25} metalness={0.3} />
              </mesh>
              <mesh position={[0.004, 0, 0.03 * lado]} scale={[0.052, 0.052, 0.03]}>
                <sphereGeometry args={[1, 24, 16]} />
                <meshStandardMaterial color="#0c1114" roughness={0.1} />
              </mesh>
            </group>
          );
        }}
      </For>
      <Show when={aberto()}>
        <mesh geometry={COLUNA} onClick={() => escolhe("coluna")}>
          {orgao("coluna", "#f3efe2")}
        </mesh>
        <lineSegments geometry={ESPINHOS}>
          <lineBasicMaterial color="#f3efe2" transparent opacity={0.75} />
        </lineSegments>
        <mesh geometry={INTESTINO} onClick={() => escolhe("intestino")}>
          {orgao("intestino", "#d8b08a")}
        </mesh>
        <For each={ORGAOS}>
          {(o, i) => (
            <mesh position={[o.em.x, o.em.y, o.em.z]} scale={o.escala} rotation={[0, 0, o.gira ?? 0]} onClick={() => escolhe(DO_ORGAO[i()])}>
              <sphereGeometry args={[1, 32, 24]} />
              {orgao(DO_ORGAO[i()], o.cor, o.brilho ?? 0)}
            </mesh>
          )}
        </For>
      </Show>

    </>
  );
}

export default useFactors().film
  ? film({ width: W, height: H, fps: 60, frames: 240, view: () => <Vivo sozinho /> })
  : game({ width: W, height: H, view: () => <Vivo /> });
