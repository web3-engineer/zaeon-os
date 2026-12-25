import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { uniformesEnergia, vivificar } from "./energiaNave";
import { juntarNave } from "./juntarNave";

const energia = uniformesEnergia({ x: 0, z: 0 });
const neon = (c: number, opacity: number) => { const m = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }); vivificar(m, energia); return m; };
const caixa = (m: THREE.Material, x: number) => { const k = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m); k.position.x = x; return k; };
const malhas = (r: THREE.Object3D) => { const out: THREE.Mesh[] = []; r.traverse((n) => { if ((n as THREE.Mesh).isMesh) out.push(n as THREE.Mesh); }); return out; };
const nada = () => undefined;
const vivo = (m: THREE.MeshBasicMaterial) => vivificar(m, energia);

describe("juntar a nave (menos desenhos no celular, a mesma imagem)", () => {
  it("neons de cores e forças diferentes viram UM desenho, com a cor e a força nos vértices", () => {
    const raiz = new THREE.Group(), a = neon(0x45f0ff, 0.9), b = neon(0xff2fb4, 0.25); raiz.add(caixa(a, 0), caixa(b, 5));
    const criados = juntarNave(raiz, { passo: nada, vivificar: vivo }), ms = malhas(raiz);
    expect(ms).toHaveLength(1); expect(criados).toEqual([ms[0]!.material]);
    const cor = ms[0]!.geometry.attributes.color!; expect(cor.itemSize).toBe(4);
    const n = cor.count / 2, de = (i: number) => [cor.getX(i), cor.getY(i), cor.getZ(i), cor.getW(i)];
    [a.color.r, a.color.g, a.color.b, 0.9].forEach((v, i) => expect(de(0)[i]).toBeCloseTo(v, 5));
    [b.color.r, b.color.g, b.color.b, 0.25].forEach((v, i) => expect(de(n)[i]).toBeCloseTo(v, 5));
  });
  it("o neon que pulsa continua com o material dele", () => {
    const raiz = new THREE.Group(), pulsa = neon(0xff2fb4, 0.5), anel = caixa(pulsa, 9); raiz.add(anel, caixa(neon(0x45f0ff, 1), 0), caixa(neon(0x45f0ff, 0.5), 2));
    juntarNave(raiz, { passo: (_, t) => { pulsa.opacity = 0.5 + 0.2 * Math.sin(t); }, vivificar: vivo });
    expect(anel.parent).toBe(raiz); expect(anel.material).toBe(pulsa); expect(malhas(raiz)).toHaveLength(2);
  });
  it("móveis instanciados parados entram no lote, no mesmo lugar; a cópia achatada em zero some; os degraus que correm ficam", () => {
    const raiz = new THREE.Group(), m = new THREE.MeshLambertMaterial(), m4 = new THREE.Matrix4();
    const movel = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), m, 3), degrau = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), m, 2);
    movel.setMatrixAt(0, m4.makeTranslation(2, 0, 0)); movel.setMatrixAt(1, m4.makeTranslation(6, 0, 0)); movel.setMatrixAt(2, m4.makeScale(1, 0, 1)); raiz.add(movel, degrau);
    juntarNave(raiz, { passo: (_, t) => { degrau.setMatrixAt(0, m4.makeTranslation(t, 0, 0)); degrau.instanceMatrix.needsUpdate = true; } });
    expect(degrau.parent).toBe(raiz); expect(movel.parent).toBeNull();
    const lote = malhas(raiz).find((x) => x !== degrau)!; expect(lote.geometry.index!.count).toBe(72);
    const cx = new THREE.Box3().setFromObject(lote); expect(cx.min.x).toBeCloseTo(1.5); expect(cx.max.x).toBeCloseTo(6.5);
  });
  it("peça com shader próprio (o casco lê a posição dela) não entra em lote", () => {
    const raiz = new THREE.Group(), s = new THREE.ShaderMaterial(), a = caixa(s, 0), b = caixa(s, 3); raiz.add(a, b);
    juntarNave(raiz, { passo: nada });
    expect(a.parent).toBe(raiz); expect(b.parent).toBe(raiz);
  });
});
