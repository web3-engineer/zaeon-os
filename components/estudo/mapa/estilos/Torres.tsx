"use client";
/**
 * Torres isométricas — cada ramo de cima é uma TORRE, cada folha dele é um ANDAR (na cor do estado, borda de quem
 * fez). A cidade inteira é medida e encaixada no quadro (cabe qualquer quantidade de torres e andares).
 */
import type { ReactElement } from "react";
import { cortar, folhas, montarArvore } from "@/lib/estudo/mapa/mapa";
import { C } from "../../estilo";
import { corDoEstado } from "../cores";
import { classeAgora, contorno, f, H, Moldura, No, Vazio, W, type PropsEstilo } from "./comum";

type P2 = [number, number];
const iso = (x: number, y: number, z: number): P2 => [(x - y) * 40, (x + y) * 20 - z * 22];

export default function Torres(p: PropsEstilo) {
  const r = montarArvore(p.mapa);
  if (!r || !r.filhos.length) return <Moldura estilo="torres" titulo={p.mapa.titulo}><Vazio /></Moldura>;
  const tops = r.filhos;
  const cols = Math.ceil(Math.sqrt(tops.length));
  const lugar = (i: number): P2 => [(i % cols) * 1.9, Math.floor(i / cols) * 1.9];
  // a altura do andar encolhe quando a torre é muito alta (até 8 andares cabem inteiros)
  const maisAlta = Math.max(...tops.map((t) => folhas(t).length));
  const hz = Math.min(1, 8 / Math.max(maisAlta, 1));
  // medir a cidade
  const pts: P2[] = [];
  tops.forEach((t, i) => {
    const [x, y] = lugar(i), n = folhas(t).length;
    pts.push(iso(x, y, 0), iso(x + 1, y, 0), iso(x, y + 1, 0), iso(x + 1, y + 1, 0), iso(x, y, n * hz + 1.4), iso(x + 1, y + 1, n * hz + 1.4));
  });
  const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const esc = Math.min((W - 40) / Math.max(maxX - minX, 1), (H - 60) / Math.max(maxY - minY, 1), 1.6);
  const ox = (W - (maxX - minX) * esc) / 2 - minX * esc, oy = (H - 30 - (maxY - minY) * esc) / 2 - minY * esc + 6;
  const t2 = (q: P2): string => `${f(ox + q[0] * esc)} ${f(oy + q[1] * esc)}`;

  const ordem = tops.map((t, i) => ({ t, l: lugar(i) })).sort((a, b) => a.l[0] + a.l[1] - (b.l[0] + b.l[1]));
  const out: ReactElement[] = [];
  for (const { t, l: [x, y] } of ordem) {
    const andares = folhas(t);
    const base = [iso(x, y, 0), iso(x + 1, y, 0), iso(x + 1, y + 1, 0), iso(x, y + 1, 0)];
    const topoZ = andares.length * hz + 0.6;
    const [lx, ly] = iso(x + 0.5, y + 0.5, topoZ);
    out.push(
      <No key={t.id} no={t} p={p}>
        <path d={`M${base.map(t2).join(" L")}Z`} fill="none" stroke={p.selecionado === t.id ? C.ambar : "rgba(127,224,255,.35)"} strokeDasharray="3 3" />
        <text x={f(ox + lx * esc)} y={f(oy + ly * esc)} fontSize={8.5} textAnchor="middle" fill={C.tinta}>{cortar(t.nome, 16)}</text>
      </No>,
    );
    andares.forEach((a, k) => {
      const z0 = k * hz, z1 = z0 + hz * 0.94;
      const topo = [iso(x, y, z1), iso(x + 1, y, z1), iso(x + 1, y + 1, z1), iso(x, y + 1, z1)];
      const dir = [iso(x + 1, y, z1), iso(x + 1, y + 1, z1), iso(x + 1, y + 1, z0), iso(x + 1, y, z0)];
      const esq = [iso(x + 1, y + 1, z1), iso(x, y + 1, z1), iso(x, y + 1, z0), iso(x + 1, y + 1, z0)];
      const cor = corDoEstado(a.estado), ct = contorno(a, p);
      const face = (q: P2[], op: number, key: string) => <path key={key} d={`M${q.map(t2).join(" L")}Z`} fill={cor} fillOpacity={op} stroke={ct.stroke} strokeWidth={ct.strokeWidth * 0.7} />;
      const [tx, ty] = iso(x + 1.05, y + 1, z0 + hz * 0.45);
      out.push(
        <No key={a.id} no={a} p={p}>
          <g className={classeAgora(a)}>{face(dir, 0.35, "d")}{face(esq, 0.22, "e")}{face(topo, 0.55, "t")}</g>
          {andares.length <= 4 && <text x={f(ox + tx * esc + 4)} y={f(oy + ty * esc + 3)} fontSize={7} fill={C.suave}>{cortar(a.nome, 12)}</text>}
        </No>,
      );
    });
  }
  return (
    <Moldura estilo="torres" titulo={p.mapa.titulo}>
      {out}
      <text x={14} y={H - 12} fontSize={8} fill={C.apagado}>cada torre = uma parte · cada andar = uma entrega</text>
    </Moldura>
  );
}
