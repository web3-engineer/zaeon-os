/**
 * MarcosDaNave — o sinal visível de cada PONTO DE INTERAÇÃO da nave (lib/cyber/coworking/pontosDaNave): um anel fino
 * no piso que pulsa e uma etiqueta curta flutuando. Barato de propósito: os anéis são UMA malha instanciada (1 draw
 * call pra todos) e cada etiqueta é um sprite com uma textura de canvas pequena. Sem luz, sem sombra, sem asset.
 */
import * as THREE from "three";
import type { PontoNave } from "@/lib/cyber/coworking/pontosDaNave";

export type MarcosDaNaveHandle = { group: THREE.Group; atualizar(t: number, perto: string | null): void; dispose(): void };

function etiqueta(texto: string, cor: number): { sprite: THREE.Sprite; soltar(): void } {
  const cv = document.createElement("canvas"); cv.width = 256; cv.height = 64;
  const x = cv.getContext("2d")!, hex = `#${cor.toString(16).padStart(6, "0")}`;
  x.fillStyle = "rgba(4,8,24,0.78)"; x.beginPath(); x.roundRect(4, 10, 248, 44, 22); x.fill();
  x.strokeStyle = hex; x.lineWidth = 2; x.stroke();
  x.fillStyle = "#eaffff"; x.font = "600 22px system-ui, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle";
  x.fillText(texto, 128, 33, 232);
  const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tx, transparent: true, depthWrite: false, toneMapped: false });
  const sprite = new THREE.Sprite(mat); sprite.scale.set(1.9, 0.475, 1);
  return { sprite, soltar() { tx.dispose(); mat.dispose(); } };
}

export function criarMarcosDaNave(pontos: readonly PontoNave[]): MarcosDaNaveHandle {
  const group = new THREE.Group(); group.name = "marcos-da-nave";
  const soltar: (() => void)[] = [];
  if (!pontos.length) return { group, atualizar() {}, dispose() {} };

  // os anéis no piso: uma malha instanciada, a cor por instância
  const geo = new THREE.RingGeometry(0.82, 0.9, 48); geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  const aneis = new THREE.InstancedMesh(geo, mat, pontos.length); aneis.frustumCulled = false;
  const m4 = new THREE.Matrix4(), cor = new THREE.Color();
  const sprites: THREE.Sprite[] = [];
  pontos.forEach((p, i) => {
    aneis.setMatrixAt(i, m4.makeTranslation(p.x, 0.03, p.z)); aneis.setColorAt(i, cor.setHex(p.cor));
    const e = etiqueta(p.titulo, p.cor); e.sprite.position.set(p.x, 2.35, p.z); e.sprite.visible = !!p.titulo; group.add(e.sprite);   // (sem título = o lugar já tem o letreiro dele, como a mesa do Conselho)
    sprites.push(e.sprite); soltar.push(e.soltar);
  });
  aneis.instanceMatrix.needsUpdate = true; if (aneis.instanceColor) aneis.instanceColor.needsUpdate = true;
  group.add(aneis); soltar.push(() => { geo.dispose(); mat.dispose(); aneis.dispose(); });

  const esc = new THREE.Vector3(), pos = new THREE.Vector3(), rot = new THREE.Quaternion();
  return {
    group,
    atualizar(t, perto) {
      // o anel respira; o do ponto ao alcance abre mais e a etiqueta dele sobe um pouco
      pontos.forEach((p, i) => {
        const ativo = p.id === perto, s = (ativo ? 1.18 : 1) + Math.sin(t * 2.2 + i * 1.7) * 0.05;
        m4.compose(pos.set(p.x, 0.03, p.z), rot, esc.set(s, 1, s)); aneis.setMatrixAt(i, m4);
        const sp = sprites[i]!; sp.position.y = 2.35 + (ativo ? 0.12 : 0) + Math.sin(t * 1.3 + i) * 0.04; (sp.material as THREE.SpriteMaterial).opacity = ativo ? 1 : 0.78;
      });
      aneis.instanceMatrix.needsUpdate = true;
    },
    dispose() { group.removeFromParent(); for (const f of soltar) f(); },
  };
}
