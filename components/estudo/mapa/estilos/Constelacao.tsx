"use client";
/**
 * Constelação — cada ramo de cima é uma constelação; as folhas dele são estrelas (cor do estado, brilho no que está
 * sendo feito), ligadas por um traço; os nós do meio viram losangos no centro das estrelas deles; o título no alto.
 */
import type { ReactElement } from "react";
import { cortar, folhas, montarArvore } from "@/lib/estudo/mapa/mapa";
import type { NoArvore } from "@/lib/estudo/mapa/tipos";
import { C } from "../../estilo";
import { corDoEstado } from "../cores";
import { classeAgora, contorno, f, H, Moldura, No, Vazio, W, type PropsEstilo } from "./comum";

/** o céu de fundo: sempre as mesmas estrelas */
const CEU = (() => {
  let s = 7;
  const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  return Array.from({ length: 70 }, () => [rnd() * W, rnd() * H, rnd() * 1.2] as const);
})();

export default function Constelacao(p: PropsEstilo) {
  const r = montarArvore(p.mapa);
  if (!r || !r.filhos.length) return <Moldura estilo="constelacao" titulo={p.mapa.titulo}><Vazio /></Moldura>;
  const tops = r.filhos;
  const cols = Math.ceil(Math.sqrt(tops.length)), linhas = Math.ceil(tops.length / cols);
  const cw = W / cols, ch = (H - 40) / linhas;
  const out: ReactElement[] = [];
  tops.forEach((t, i) => {
    const cx = cw * (i % cols) + cw / 2, cy = 40 + ch * Math.floor(i / cols) + ch / 2 + 6;
    const fs = folhas(t);
    const rx = cw * 0.34, ry = ch * 0.3;
    const pos = new Map<string, [number, number]>();
    fs.forEach((a, j) => {
      const ang = (j / Math.max(fs.length, 1)) * Math.PI * 2 + i * 0.9;
      const tremor = 0.75 + ((j * 37 + i * 11) % 10) / 40;
      pos.set(a.id, [cx + Math.cos(ang) * rx * tremor, cy + Math.sin(ang) * ry * tremor]);
    });
    out.push(<polyline key={`l${t.id}`} points={fs.map((a) => pos.get(a.id)!.map(f).join(",")).join(" ")} fill="none" stroke="rgba(127,224,255,.35)" strokeDasharray={t.estado === "falta" ? "3 3" : undefined} />);
    // os nós do meio (pastas, sub-ramos): um losango no centro das estrelas deles
    const meio = (n: NoArvore) => {
      for (const c of n.filhos) {
        if (!c.filhos.length) continue;
        const ps = folhas(c).map((x) => pos.get(x.id)!);
        const mx = ps.reduce((s, q) => s + q[0], 0) / ps.length, my = ps.reduce((s, q) => s + q[1], 0) / ps.length;
        out.push(
          <No key={c.id} no={c} p={p}>
            <path d={`M${f(mx)} ${f(my - 5)} L${f(mx + 5)} ${f(my)} L${f(mx)} ${f(my + 5)} L${f(mx - 5)} ${f(my)}Z`} fill="none" stroke={p.selecionado === c.id ? C.ambar : corDoEstado(c.estado)} />
          </No>,
        );
        meio(c);
      }
    };
    meio(t);
    out.push(
      <No key={t.id} no={t} p={p}>
        <text x={f(cx)} y={f(cy - ry - 14)} fontSize={8.5} textAnchor="middle" fill={p.selecionado === t.id ? C.ambar : C.ambar} fontWeight={p.selecionado === t.id ? 700 : 400}>{cortar(t.nome, 18)}</text>
      </No>,
    );
    fs.forEach((a) => {
      const [x, y] = pos.get(a.id)!;
      const ct = contorno(a, p), cor = corDoEstado(a.estado);
      out.push(
        <No key={a.id} no={a} p={p}>
          <circle cx={f(x)} cy={f(y)} r={f(3 + Math.min(Math.max(a.peso, 1), 3) * 1.3)} fill={cor} stroke={p.selecionado === a.id ? ct.stroke : "none"} strokeWidth={ct.strokeWidth} className={classeAgora(a)} style={{ filter: `drop-shadow(0 0 3px ${cor})` }} />
          <text x={f(x)} y={f(y + 13)} fontSize={6.8} textAnchor="middle" fill={C.suave}>{cortar(a.nome, 12)}</text>
        </No>,
      );
    });
  });
  return (
    <Moldura estilo="constelacao" titulo={p.mapa.titulo}>
      {CEU.map(([x, y, rr], i) => <circle key={`c${i}`} cx={f(x)} cy={f(y)} r={f(rr)} fill="#fff" opacity={0.3} />)}
      <No no={r} p={p}>
        <text x={W / 2} y={20} fontSize={9.5} textAnchor="middle" fill={C.tinta}>✦ {cortar(r.nome, 40)}</text>
      </No>
      {out}
    </Moldura>
  );
}
