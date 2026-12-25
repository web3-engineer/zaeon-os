/**
 * JUNTAR A NAVE (dez/2026, o dono: "no mobile já não está tão otimizado"): a nave mini era desenhada peça a peça
 * (~140 desenhos por quadro só dela) e ficava de fora dos lotes do resto do mapa. Antes dos lotes estáticos
 * (components/cyber/lotes), dois preparos que são só dela:
 *  - os MÓVEIS são InstancedMesh com 1 a 4 cópias paradas: viram peças comuns, que o lote junta com as do mesmo material;
 *  - o NEON tem um material por cor e força, mas o brilho é aditivo (a soma não depende da ordem): a cor e a força vão
 *    pros vértices e todo o neon parado passa a ser UM material.
 * O que se mexe ou pulsa fica como está (a mesma simulação dos lotes diz o que é). Nada muda na imagem.
 */
import * as THREE from "three";
import { fundirEstaticos } from "./lotes";

type Passo = (k: number, t: number) => void;
const QUADROS = 60;

/** junta as peças paradas de `raiz`; devolve o que foi criado e precisa ser descartado com a nave */
export function juntarNave(raiz: THREE.Object3D, o: { passo: Passo; vivificar?: (m: THREE.MeshBasicMaterial) => void }): THREE.Material[] {
  const neons = new Map<THREE.MeshBasicMaterial, string>(), copias = new Map<THREE.InstancedMesh, number>();
  const foto = (m: THREE.MeshBasicMaterial) => `${m.color.getHexString()}|${m.opacity}|${m.visible}`;
  raiz.traverse((n) => {
    const im = n as THREE.InstancedMesh; if (im.isInstancedMesh) copias.set(im, im.instanceMatrix.version);
    const m = (n as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
    if ((m as unknown as THREE.ShaderMaterial | undefined)?.isShaderMaterial) n.userData.semLote = true;   // (o shader do casco lê a posição da peça: o lote muda a origem dela e a cor saía outra)
    if (m && !Array.isArray(m) && m.userData.neonVivo) neons.set(m, foto(m));
  });
  for (let k = 0; k < QUADROS; k++) {   // (o que muda, muda: os degraus da escada rolante, o anel que pulsa, a luz dos drones)
    o.passo(k, k * 0.37);
    for (const [im, v] of copias) if (im.instanceMatrix.version !== v) copias.delete(im);
    for (const [m, f] of neons) if (foto(m) !== f) neons.delete(m);
  }
  for (const im of copias.keys()) if (!im.instanceColor && !Array.isArray(im.material) && !im.children.length) soltarCopias(im);
  const criados: THREE.Material[] = [];
  if (o.vivificar) {
    const junto = new Map<string, THREE.MeshBasicMaterial>();
    raiz.traverse((n) => {
      const x = n as THREE.Mesh, m = x.material as THREE.MeshBasicMaterial;
      if (!x.isMesh || (x as THREE.InstancedMesh).isInstancedMesh || !neons.has(m) || m.map) return;
      let u = junto.get(m.userData.neonVivo as string);
      if (!u) {
        u = new THREE.MeshBasicMaterial({ transparent: true, vertexColors: true, blending: m.blending, depthWrite: m.depthWrite, side: m.side });
        o.vivificar!(u); junto.set(m.userData.neonVivo as string, u); criados.push(u);
      }
      const g = x.geometry.clone(), nV = g.attributes.position!.count, cor = new Float32Array(nV * 4);
      for (let i = 0; i < nV; i++) cor.set([m.color.r, m.color.g, m.color.b, m.opacity], i * 4);
      g.setAttribute("color", new THREE.BufferAttribute(cor, 4)); x.geometry = g; x.material = u;
    });
  }
  fundirEstaticos(raiz, { passo: o.passo, quadros: QUADROS });
  return criados;
}

/** um InstancedMesh parado vira peças comuns no mesmo lugar (cópia achatada em zero não aparece: nem entra) */
function soltarCopias(im: THREE.InstancedMesh) {
  const pai = im.parent; if (!pai) return;
  im.updateMatrix();
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < im.count; i++) {
    im.getMatrixAt(i, m4); if (Math.abs(m4.determinant()) < 1e-9) continue;
    const p = new THREE.Mesh(im.geometry, im.material); p.renderOrder = im.renderOrder; p.visible = im.visible;
    p.applyMatrix4(m4.premultiply(im.matrix)); pai.add(p);
  }
  pai.remove(im); im.dispose();
}
