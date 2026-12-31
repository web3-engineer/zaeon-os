import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { vestirAstronauta } from "./CorpoAstronauta";

const abrir = (m: "m" | "f") => {
  const b = readFileSync(`public/avatars/traje/traje-${m}.glb`);
  return new Promise<GLTF>((ok, erro) => new GLTFLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, "", ok, erro));
};

/** O defeito da "luva" (dez/2026): um punho em cone preso no osso da MÃO subia pelo antebraço por cima do bracelete do
 *  traje, e saía do braço quando o pulso dobrava. Nada preso na mão pode passar do pulso pra trás. */
describe("as mãos do traje", () => {
  for (const m of ["m", "f"] as const) it(`traje-${m}: só o repulsor da palma, sem peça subindo pelo antebraço`, async () => {
    const gltf = await abrir(m), corpo = new THREE.Group(), modelo = clone(gltf.scene);
    modelo.rotation.y = Math.PI; corpo.add(modelo); corpo.updateMatrixWorld(true);
    const h = vestirAstronauta(gltf, modelo, corpo);
    corpo.updateMatrixWorld(true);
    const grupos: THREE.Object3D[] = [];
    h.cena.traverse((o) => { if (o.name.startsWith("repulsor")) grupos.push(o); });
    expect(grupos).toHaveLength(2);
    for (const g of grupos) {
      const inv = g.matrixWorld.clone().invert(), v = new THREE.Vector3(); let min = Infinity;   // (y = pros dedos; 0 = o pulso)
      g.traverse((o) => { const x = o as THREE.Mesh; if (!x.isMesh) return; const p = x.geometry.attributes.position!; for (let i = 0; i < p.count; i++) min = Math.min(min, v.fromBufferAttribute(p, i).applyMatrix4(x.matrixWorld).applyMatrix4(inv).y); });
      expect(min).toBeGreaterThan(-0.01);
    }
    expect(h.repulsor("direita", new THREE.Vector3())).not.toBeNull();   // os poderes continuam saindo da palma
    expect(h.repulsor("esquerda", new THREE.Vector3())).not.toBeNull();
    h.dispose();
  });
});
