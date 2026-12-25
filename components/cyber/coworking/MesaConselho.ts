/**
 * MesaConselho — a MESA DO CONSELHO em 3D na nave inicial (fatia "conselho" do coworking vivo).
 *
 * Uma mesa de LUZ (projeção, sem colisão) com três lugares em volta: a Aura (o retrato dela, no shader de holograma da
 * capela), o Mentor do domínio e o Crítico Científico (um emblema cada), sempre de frente pra câmera. O aro de cada lugar
 * pega a cor do voto; quem
 * falou por último cresce e pulsa; o letreiro em cima do tampo mostra a afirmação e o veredito. Em modo demonstração o
 * letreiro diz "DEMONSTRAÇÃO". Leve: 3 planos + 3 aros + tampo + aro do piso + letreiro (9 desenhos), texturas de
 * canvas redesenhadas só quando o estado muda. Coordenadas LOCAIS da nave.
 */
import * as THREE from "three";
import { MESA_CONSELHO } from "@/lib/cyber/coworking/pontosDaNave";
import { ASSENTOS, COR_VEREDITO, COR_VOTO, PAPEIS, ROTULO_VEREDITO, ROTULO_VOTO, fraseDaMesa, mesaVazia, type EstadoMesa, type PapelMembro } from "@/lib/cyber/coworking/mesaConselho";
import { HOLO_FRAG, HOLO_VERT } from "../HoloZaeon";

export type MesaConselhoHandle = {
  group: THREE.Group;
  /** o estado da mesa (lib/cyber/coworking/mesaConselho) e se é a demonstração */
  definir(m: EstadoMesa, demo: boolean): void;
  atualizar(dt: number, t: number, cam: THREE.Vector3): void;
  dispose(): void;
};

const hex = (c: number) => `#${c.toString(16).padStart(6, "0")}`;
const ALTURA = { tampo: 0.82, rosto: 1.55, letreiro: 2.55 } as const;

function quebrar(x: CanvasRenderingContext2D, texto: string, largura: number, max: number): string[] {
  const out: string[] = []; let linha = "";
  for (const p of texto.split(" ")) {
    const t = linha ? `${linha} ${p}` : p;
    if (x.measureText(t).width > largura && linha) { out.push(linha); linha = p; if (out.length === max) break; } else linha = t;
  }
  if (out.length < max && linha) out.push(linha);
  if (out.length === max && texto.split(" ").join(" ").length > out.join(" ").length) out[max - 1] = `${out[max - 1]!.replace(/.{0,2}$/, "")}…`;
  return out;
}

export function criarMesaConselho(o: { low: boolean }): MesaConselhoHandle {
  const g = new THREE.Group(); g.position.set(MESA_CONSELHO.x, 0, MESA_CONSELHO.z);
  const lixo: { dispose(): void }[] = [];
  const guardar = <T extends { dispose(): void }>(x: T): T => { lixo.push(x); return x; };
  const aditivo = (c: number, op: number) => guardar(new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  // o tampo de luz e o aro no piso
  const tampoM = aditivo(0xb98cff, 0.16);
  const tampo = new THREE.Mesh(guardar(new THREE.CylinderGeometry(MESA_CONSELHO.raio, MESA_CONSELHO.raio * 0.86, 0.05, o.low ? 24 : 40)), tampoM); tampo.position.y = ALTURA.tampo; g.add(tampo);
  const pe = new THREE.Mesh(guardar(new THREE.CylinderGeometry(0.06, 0.34, ALTURA.tampo, 12, 1, true)), aditivo(0xb98cff, 0.1)); pe.position.y = ALTURA.tampo / 2; g.add(pe);
  const piso = new THREE.Mesh(guardar(new THREE.RingGeometry(MESA_CONSELHO.lugares + 0.32, MESA_CONSELHO.lugares + 0.4, o.low ? 40 : 72)), aditivo(0xb98cff, 0.5)); piso.rotation.x = -Math.PI / 2; piso.position.y = 0.03; g.add(piso);

  // os três lugares: 120° um do outro, o primeiro (a Aura) de costas pra popa, virado pro meio da nave
  const loader = new THREE.TextureLoader();
  let morto = false;
  const lugares = PAPEIS.map((papel, i) => {
    const a = Math.PI / 2 + (i * Math.PI * 2) / 3, lx = Math.cos(a) * MESA_CONSELHO.lugares, lz = Math.sin(a) * MESA_CONSELHO.lugares;
    const no = new THREE.Group(); no.position.set(lx, 0, lz); g.add(no);
    const aroM = aditivo(ASSENTOS[papel].cor, 0.55);
    const aro = new THREE.Mesh(guardar(new THREE.TorusGeometry(0.42, 0.022, 6, o.low ? 24 : 40)), aroM); aro.rotation.x = Math.PI / 2; aro.position.y = 0.05; no.add(aro);
    const rosto = new THREE.Group(); rosto.position.y = ALTURA.rosto; no.add(rosto);
    let mat: THREE.Material;
    if (papel === "verificador") {
      // a Aura: o retrato dela (o mesmo dos crachás vivos), no holograma
      const uni = { uMap: { value: null as THREE.Texture | null }, uT: { value: 0 }, uRevela: { value: 1 }, uAlpha: { value: 1 }, uGlitch: { value: 0 }, uTem: { value: 0 }, uIra: { value: 0 } };
      loader.load("/avatars/aura/idle.sm.webp", (tx) => { if (morto) { tx.dispose(); return; } tx.colorSpace = THREE.SRGBColorSpace; lixo.push(tx); uni.uMap.value = tx; uni.uTem.value = 1; });
      mat = guardar(new THREE.ShaderMaterial({ uniforms: uni, vertexShader: HOLO_VERT, fragmentShader: HOLO_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    } else {
      // o Mentor e o Crítico: um emblema de luz com a inicial
      const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d")!;
      const cor = hex(ASSENTOS[papel].cor);
      x.strokeStyle = cor; x.lineWidth = 5; x.beginPath(); x.arc(64, 64, 52, 0, Math.PI * 2); x.stroke();
      x.globalAlpha = 0.18; x.fillStyle = cor; x.beginPath(); x.arc(64, 64, 52, 0, Math.PI * 2); x.fill(); x.globalAlpha = 1;
      x.fillStyle = "#fff"; x.font = "700 62px system-ui, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(ASSENTOS[papel].nome[0]!, 64, 68);
      const tx = guardar(new THREE.CanvasTexture(c)); tx.colorSpace = THREE.SRGBColorSpace;
      mat = guardar(new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    }
    const plano = new THREE.Mesh(guardar(new THREE.PlaneGeometry(0.78, 0.78)), mat); plano.renderOrder = 6; rosto.add(plano);
    return { papel, no, aro, aroM, rosto, mat };
  });

  // o letreiro: a afirmação e o que a mesa está fazendo
  const cv = document.createElement("canvas"); cv.width = 768; cv.height = 256;
  const ctx = cv.getContext("2d")!, ltx = guardar(new THREE.CanvasTexture(cv)); ltx.colorSpace = THREE.SRGBColorSpace;
  const letreiro = new THREE.Mesh(guardar(new THREE.PlaneGeometry(2.7, 0.9)), guardar(new THREE.MeshBasicMaterial({ map: ltx, transparent: true, depthWrite: false, side: THREE.DoubleSide })));
  letreiro.position.y = ALTURA.letreiro; letreiro.renderOrder = 7; g.add(letreiro);
  function desenhar(m: EstadoMesa, demo: boolean) {
    const W = cv.width, H = cv.height; ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "rgba(8,10,26,0.82)"; ctx.beginPath(); ctx.roundRect(4, 4, W - 8, H - 8, 26); ctx.fill();
    const cor = m.atual?.veredito ? hex(COR_VEREDITO[m.atual.veredito]) : "#b98cff";
    ctx.strokeStyle = cor; ctx.lineWidth = 3; ctx.stroke();
    ctx.textAlign = "left"; ctx.textBaseline = "top";
    ctx.fillStyle = cor; ctx.font = "700 24px system-ui, sans-serif"; ctx.fillText("CONSELHO", 28, 22);
    if (demo) { ctx.textAlign = "right"; ctx.fillStyle = "#ffc46b"; ctx.fillText("DEMONSTRAÇÃO", W - 28, 22); ctx.textAlign = "left"; }
    ctx.fillStyle = "#ffffff"; ctx.font = "500 28px system-ui, sans-serif";
    const r = m.resumo;
    const texto = m.atual?.afirmacao ?? (m.fase === "vazia" ? "Chegue perto e aperte F para ver um debate."
      : m.fase === "fim" && r ? `${r.comprovado} comprovadas · ${r.corrigido} corrigidas · ${r.suposicao} suposições · ${r.em_revisao} em revisão` : "");
    quebrar(ctx, texto, W - 56, 3).forEach((l, i) => ctx.fillText(l, 28, 64 + i * 36));
    ctx.fillStyle = cor; ctx.font = "600 24px system-ui, sans-serif"; ctx.textBaseline = "bottom";
    const rodape = m.atual?.veredito ? `Veredito: ${ROTULO_VEREDITO[m.atual.veredito]}` : m.fase === "debatendo" && m.falou && m.atual?.votos[m.falou] ? `${ASSENTOS[m.falou].nome}: ${ROTULO_VOTO[m.atual.votos[m.falou]!.voto]}` : m.fase === "fim" ? "Rodada encerrada." : fraseDaMesa(m);
    ctx.fillText(rodape, 28, H - 22, W - 56);
    ltx.needsUpdate = true;
  }

  let estado: EstadoMesa | null = null, emDemo = false, falou: PapelMembro | null = null;
  const pintar = () => {
    if (!estado) return;
    for (const l of lugares) { const v = estado.atual?.votos[l.papel]; l.aroM.color.setHex(v ? COR_VOTO[v.voto] : ASSENTOS[l.papel].cor); l.aroM.opacity = v ? 0.95 : 0.45; }
    tampoM.color.setHex(estado.atual?.veredito ? COR_VEREDITO[estado.atual.veredito] : 0xb98cff);
    falou = estado.falou; desenhar(estado, emDemo);
  };
  const wpos = new THREE.Vector3();
  estado = mesaVazia(); pintar();   // nasce livre, já com o letreiro desenhado
  return {
    group: g,
    definir(m, demo) { if (m === estado && demo === emDemo) return; estado = m; emDemo = demo; pintar(); },
    atualizar(_dt, t, cam) {
      g.getWorldPosition(wpos);
      const rumo = Math.atan2(cam.x - wpos.x, cam.z - wpos.z);
      letreiro.rotation.y = rumo;
      const vivo = !!estado && estado.fase !== "vazia";
      tampoM.opacity = (vivo ? 0.2 : 0.12) + (vivo ? Math.sin(t * 2.2) * 0.04 : 0);
      for (const l of lugares) {
        // os rostos ficam sempre de frente pra quem olha (de lado não dava pra ler); quem falou por último cresce e balança de leve
        l.rosto.rotation.y = rumo;
        const fala = falou === l.papel, s = fala ? 1.12 + Math.sin(t * 7) * 0.03 : 1;
        l.rosto.scale.setScalar(s); l.rosto.position.y = ALTURA.rosto + Math.sin(t * 0.9 + l.no.position.x) * 0.025;
        const u = (l.mat as THREE.ShaderMaterial).uniforms; if (u?.uT) u.uT.value = t;
      }
    },
    dispose() { morto = true; for (const x of lixo) x.dispose(); g.removeFromParent(); },
  };
}
