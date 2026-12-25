/**
 * PainelABordo — o quadro de luz "A BORDO" na copa da nave inicial (fatia "vivo" do coworking vivo): quem está a bordo,
 * quem está falando, os estudos em andamento de quem olha e o que a mesa do Conselho faz.
 * UM plano com textura de canvas (1 desenho). A textura só é redesenhada quando o conteúdo muda
 * (lib/cyber/coworking/aBordo `assinaturaABordo`); nada acontece por quadro além de um brilho leve.
 */
import * as THREE from "three";
import { PAINEL_A_BORDO, assinaturaABordo, type ConteudoABordo } from "@/lib/cyber/coworking/aBordo";

export type PainelABordoHandle = { group: THREE.Group; definir(c: ConteudoABordo): void; atualizar(t: number): void; dispose(): void };

export function criarPainelABordo(o: { low: boolean }): PainelABordoHandle {
  const P = PAINEL_A_BORDO, g = new THREE.Group(); g.position.set(P.x, P.y, P.z); g.rotation.y = Math.atan2(P.olha.x - P.x, P.olha.z - P.z);
  const cv = document.createElement("canvas"); cv.width = o.low ? 512 : 768; cv.height = Math.round(cv.width * (P.altura / P.largura));
  const x = cv.getContext("2d")!, tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const geo = new THREE.PlaneGeometry(P.largura, P.altura), plano = new THREE.Mesh(geo, mat); plano.renderOrder = 5; g.add(plano);
  let assinatura = "";
  function desenhar(c: ConteudoABordo) {
    const W = cv.width, H = cv.height, k = W / 512;   // (as medidas abaixo são pra uma tela de 512 de largura: letra grande, lê-se de longe) x.clearRect(0, 0, W, H);
    x.fillStyle = "rgba(6,12,28,0.84)"; x.beginPath(); x.roundRect(4, 4, W - 8, H - 8, 22 * k); x.fill();
    x.strokeStyle = "#45f0ff"; x.lineWidth = 2.5 * k; x.stroke();
    x.textBaseline = "top"; x.textAlign = "left";
    x.fillStyle = "#7fe8ff"; x.font = `700 ${22 * k}px system-ui, sans-serif`; x.fillText("A BORDO", 26 * k, 20 * k);
    x.textAlign = "right"; x.fillStyle = "rgba(255,255,255,0.6)"; x.font = `500 ${20 * k}px system-ui, sans-serif`;
    const total = c.pessoas.length + c.maisPessoas; x.fillText(total === 1 ? "só você" : `${total} pessoas`, W - 26 * k, 21 * k); x.textAlign = "left";
    let y = 58 * k;
    for (const p of c.pessoas) {
      x.fillStyle = p.falando ? "#54e39a" : p.eu ? "#7fe8ff" : "rgba(255,255,255,0.5)"; x.beginPath(); x.arc(36 * k, y + 14 * k, 6 * k, 0, Math.PI * 2); x.fill();
      x.fillStyle = "#ffffff"; x.font = `${p.eu ? 600 : 500} ${24 * k}px system-ui, sans-serif`; x.fillText(p.eu && p.nome !== "Você" ? `${p.nome} (você)` : p.nome, 54 * k, y, W * 0.5 - 64 * k);
      if (p.falando) { x.fillStyle = "#54e39a"; x.font = `500 ${18 * k}px system-ui, sans-serif`; x.fillText("falando", 54 * k + Math.min(x.measureText(p.nome).width * 1.4 + 14 * k, W * 0.5 - 150 * k), y + 5 * k); }
      y += 34 * k;
    }
    if (c.maisPessoas) { x.fillStyle = "rgba(255,255,255,0.55)"; x.font = `500 ${20 * k}px system-ui, sans-serif`; x.fillText(`e mais ${c.maisPessoas}`, 54 * k, y); }
    // a coluna da direita: os estudos em andamento
    const cx = W * 0.5 + 8 * k, cw = W - cx - 26 * k; y = 58 * k;
    x.fillStyle = "rgba(255,255,255,0.6)"; x.font = `600 ${18 * k}px system-ui, sans-serif`; x.fillText(c.estudos.length ? "ESTUDOS EM ANDAMENTO" : "SEM ESTUDO EM ANDAMENTO", cx, y, cw); y += 30 * k;
    for (const e of c.estudos) {
      x.fillStyle = "#ffffff"; x.font = `500 ${21 * k}px system-ui, sans-serif`; x.fillText(e.titulo, cx, y, cw); y += 28 * k;
      x.fillStyle = "rgba(255,255,255,0.14)"; x.beginPath(); x.roundRect(cx, y, cw, 7 * k, 4 * k); x.fill();
      x.fillStyle = "#54e39a"; x.beginPath(); x.roundRect(cx, y, Math.max(7 * k, (cw * e.pct) / 100), 7 * k, 4 * k); x.fill(); y += 22 * k;
    }
    if (c.rodape) { x.fillStyle = "#b98cff"; x.font = `600 ${20 * k}px system-ui, sans-serif`; x.textBaseline = "bottom"; x.fillText(c.rodape, 26 * k, H - 18 * k, W - 52 * k); }
    tx.needsUpdate = true;
  }
  return {
    group: g,
    definir(c) { const a = assinaturaABordo(c); if (a === assinatura) return; assinatura = a; desenhar(c); },
    atualizar(t) { mat.opacity = 0.93 + Math.sin(t * 1.7) * 0.05; },
    dispose() { tx.dispose(); mat.dispose(); geo.dispose(); g.removeFromParent(); },
  };
}
