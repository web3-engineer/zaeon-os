/**
 * ZaeonCentro — o ROSTO de anime da Zaeon em HOLOGRAMA no centro da nave inicial (fatia "zaeon" do coworking vivo).
 *
 * O mesmo retrato dos crachás vivos (public/avatars/zaeon — nada de arquivo novo) e o MESMO shader de holograma da
 * capela (components/cyber/HoloZaeon: o fundo azul some, tom ciano, linhas de varredura), só que do tamanho da nave e
 * leve: um plano, um brilho, um aro e um feixe (4 desenhos). No modo leve usa as versões pequenas (~7 KB cada).
 *
 * Vive sozinha: pisca; sorri quando alguém chega perto; vira o rosto pra quem está perto (gira só em Y, com calma);
 * com a conversa aberta, faz a cara de pensando enquanto espera a resposta e mexe a boca quando ela chega.
 * Coordenadas LOCAIS da nave (lib/cyber/naveMini): filho do grupo da nave.
 */
import * as THREE from "three";
import { NAVE_MINI } from "@/lib/cyber/naveMini";
import { HOLO_FRAG, HOLO_VERT } from "../HoloZaeon";
import { glowTex } from "../CenaCosmica";
import type { HumorZaeon } from "@/lib/cyber/coworking/zaeonGuia";

const ESTADOS = ["idle", "blink", "talk", "talk_half", "smile", "think"] as const;
type Estado = (typeof ESTADOS)[number];
/** o tamanho do retrato (m), a altura do centro dele acima do piso e de quão longe ela nota alguém */
export const ZAEON_CENTRO = { tam: 1.7, y: 2.85, nota: 7.5 } as const;

export type ZaeonCentroHandle = {
  group: THREE.Group;
  /** o que a conversa está fazendo agora */
  humor(h: HumorZaeon): void;
  /** sorri por `seg` segundos (alguém chegou a bordo) */
  sorrir(seg: number): void;
  /** `eu` = onde a pessoa está (local da nave) ou null se não está dentro; `cam` = a câmera no MUNDO */
  atualizar(dt: number, t: number, eu: { x: number; z: number } | null, cam: THREE.Vector3): void;
  dispose(): void;
};

export function criarZaeonCentro(o: { low: boolean }): ZaeonCentroHandle {
  const R = NAVE_MINI.roda, T = ZAEON_CENTRO.tam;
  const g = new THREE.Group(); g.position.set(R.x, 0, R.z);
  const rosto = new THREE.Group(); rosto.position.y = ZAEON_CENTRO.y; g.add(rosto);
  const texs: Partial<Record<Estado, THREE.Texture>> = {}, loader = new THREE.TextureLoader();
  const uni = { uMap: { value: null as THREE.Texture | null }, uT: { value: 0 }, uRevela: { value: 1 }, uAlpha: { value: 0 }, uGlitch: { value: 0 }, uTem: { value: 0 }, uIra: { value: 0 } };
  let morto = false;
  for (const e of ESTADOS) loader.load(`/avatars/zaeon/${e}${o.low ? ".sm" : ""}.webp`, (tx) => {
    if (morto) { tx.dispose(); return; }
    tx.colorSpace = THREE.SRGBColorSpace; texs[e] = tx; if (e === "idle") { uni.uMap.value = tx; uni.uTem.value = 1; }
  });
  const mat = new THREE.ShaderMaterial({ uniforms: uni, vertexShader: HOLO_VERT, fragmentShader: HOLO_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const plano = new THREE.Mesh(new THREE.PlaneGeometry(T, T), mat); plano.renderOrder = 6; rosto.add(plano);
  const tGlow = glowTex("rgba(140,240,255,0.45)", "rgba(40,140,255,0.1)");
  const brilho = new THREE.Sprite(new THREE.SpriteMaterial({ map: tGlow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 })); brilho.scale.setScalar(T * 1.5); brilho.position.z = -0.05; rosto.add(brilho);
  const aditivo = (c: number, op: number) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  // o feixe sai do meio da mesa/lareira e abre até a base do retrato; o aro gira embaixo dele
  const base = ZAEON_CENTRO.y - T * 0.5, pe = 1.7;
  const feixe = new THREE.Mesh(new THREE.CylinderGeometry(T * 0.4, 0.12, base - pe, 20, 1, true).translate(0, (base - pe) / 2, 0), aditivo(0x7fe8ff, 0.1)); feixe.position.y = pe; g.add(feixe);
  const aro = new THREE.Mesh(new THREE.TorusGeometry(T * 0.4, 0.018, 6, 48), aditivo(0x9ff0ff, 0.85)); aro.rotation.x = Math.PI / 2; aro.position.y = base + 0.06; g.add(aro);

  let estado: Estado = "idle", humor: HumorZaeon = "parada", piscaEm = 2.5, troca = 0, sorriAte = 0, falaAte = 0, agora = 0, perto = false, alfa = 0, rumo = Math.PI;   // (nasce olhando pra popa, de onde se chega)
  const usar = (e: Estado) => { const tx = texs[e] ?? texs.idle; if (tx && uni.uMap.value !== tx) uni.uMap.value = tx; estado = e; };
  const wpos = new THREE.Vector3();
  return {
    group: g,
    humor(h) { if (h === "falando" && humor !== "falando") falaAte = agora + 4; humor = h; },
    sorrir(seg) { sorriAte = Math.max(sorriAte, agora + seg); },
    atualizar(dt, t, eu, cam) {
      agora = t; uni.uT.value = t;
      alfa = Math.min(1, alfa + dt / 1.2); uni.uAlpha.value = alfa;   // acende devagar quando a nave monta
      rosto.position.y = ZAEON_CENTRO.y + Math.sin(t * 0.9) * 0.035;
      // pra onde olha: quem está perto (a pessoa, no referencial da nave); sem ninguém perto, a câmera
      const dx = eu ? eu.x - R.x : 0, dz = eu ? eu.z - R.z : 0, d = eu ? Math.hypot(dx, dz) : Infinity;
      const chegou = d < ZAEON_CENTRO.nota;
      if (chegou && !perto) sorriAte = t + 2.2;   // alguém chegou: ela sorri
      perto = chegou;
      let alvo = rumo;
      if (chegou && d > 0.4) alvo = Math.atan2(dx, dz);
      else if (!eu || !chegou) { g.getWorldPosition(wpos); alvo = Math.atan2(cam.x - wpos.x, cam.z - wpos.z); }
      let dif = alvo - rumo; dif = Math.atan2(Math.sin(dif), Math.cos(dif));
      rumo += dif * Math.min(1, dt * 2.4); rosto.rotation.y = rumo;
      uni.uGlitch.value = Math.sin(t * 0.63) > 0.95 ? 1 : 0;
      // o rosto: pensando → falando (a boca) → sorrindo → piscando
      troca -= dt;
      if (humor === "pensando") usar("think");
      else if (humor === "falando" && t < falaAte) { if (troca <= 0) { troca = 0.08 + Math.random() * 0.08; const r = Math.random(); usar(r < 0.45 ? "talk" : r < 0.8 ? "talk_half" : "idle"); } }
      else if (t < sorriAte) usar("smile");
      else { piscaEm -= dt; if (piscaEm <= 0) { usar("blink"); if (piscaEm < -0.13) piscaEm = 2.5 + Math.random() * 3; } else if (estado !== "idle") usar("idle"); }
      aro.rotation.z += dt * 0.7;
      (aro.material as THREE.MeshBasicMaterial).opacity = 0.85 * alfa;
      (feixe.material as THREE.MeshBasicMaterial).opacity = (humor === "parada" ? 0.1 : 0.16) * alfa;
      (brilho.material as THREE.SpriteMaterial).opacity = (humor === "parada" ? 0.4 : 0.6) * alfa;
    },
    dispose() {
      morto = true;
      for (const tx of Object.values(texs)) tx?.dispose(); tGlow.dispose();
      g.traverse((x) => { const m = x as THREE.Mesh; m.geometry?.dispose(); const mt = (m as { material?: THREE.Material | THREE.Material[] }).material; if (mt) (Array.isArray(mt) ? mt : [mt]).forEach((q) => q.dispose()); });
      g.removeFromParent();
    },
  };
}
