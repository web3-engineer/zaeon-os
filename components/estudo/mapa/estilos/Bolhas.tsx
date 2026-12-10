"use client";
/**
 * Bolhas — no estilo do repo-visualizer da GitHub Next: quem tem filhos é uma bolha tracejada com os filhos dentro,
 * as folhas são bolhas cheias na cor do estado; o tamanho é o peso. Em qualquer profundidade.
 */
import type { ReactElement } from "react";
import { cortar, montarArvore } from "@/lib/estudo/mapa/mapa";
import type { NoArvore } from "@/lib/estudo/mapa/tipos";
import { C } from "../../estilo";
import { corDoEstado } from "../cores";
import { classeAgora, contorno, f, Moldura, No, Vazio, type PropsEstilo } from "./comum";

export default function Bolhas(p: PropsEstilo) {
  const r = montarArvore(p.mapa);
  if (!r || !r.filhos.length) return <Moldura estilo="bolhas" titulo={p.mapa.titulo}><Vazio /></Moldura>;
  const out: ReactElement[] = [];
  const bolha = (n: NoArvore, cx: number, cy: number, R: number) => {
    const ct = contorno(n, p);
    if (!n.filhos.length) {
      out.push(
        <No key={n.id} no={n} p={p}>
          <circle cx={f(cx)} cy={f(cy)} r={f(R)} fill={corDoEstado(n.estado)} fillOpacity={0.3} stroke={ct.stroke} strokeWidth={ct.strokeWidth} className={classeAgora(n)} />
          {R >= 11 && <text x={f(cx)} y={f(cy + 3)} fontSize={Math.min(9, R / 2.2)} textAnchor="middle" fill={C.tinta}>{cortar(n.nome, Math.max(3, Math.floor(R / 2.6)))}</text>}
        </No>,
      );
      return;
    }
    out.push(
      <No key={n.id} no={n} p={p}>
        <circle cx={f(cx)} cy={f(cy)} r={f(R)} fill="rgba(127,224,255,.04)" stroke={p.selecionado === n.id ? C.ambar : corDoEstado(n.estado)}
          strokeWidth={p.selecionado === n.id ? 2.6 : 1.1} strokeDasharray={n === r ? undefined : "3 3"} />
        <text x={f(cx)} y={f(cy - R + 11)} fontSize={8.5} textAnchor="middle" fill={C.suave}>{cortar(n.nome, Math.max(4, Math.floor(R / 3)))}</text>
      </No>,
    );
    const fs = n.filhos;
    if (fs.length === 1) { bolha(fs[0], cx, cy + 6, R * 0.78); return; }
    const total = Math.max(n.pesoTotal, 1);
    // os filhos num anel por dentro, o raio de cada um pelo peso (encolhido até caber na volta)
    let raios = fs.map((c) => Math.max(4, R * 0.62 * Math.sqrt(Math.max(c.pesoTotal, 1) / total)));
    const anel = (rs: number[]) => R - Math.max(...rs) - 4;
    const cabe = (rs: number[]) => rs.reduce((s, x) => s + 2 * x, 0) <= 2 * Math.PI * Math.max(anel(rs), 1) * 0.95;
    for (let k = 0; k < 20 && !cabe(raios); k++) raios = raios.map((x) => Math.max(3, x * 0.88));
    const dist = Math.max(anel(raios), 0);
    let a = -Math.PI / 2;
    const soma = raios.reduce((s, x) => s + x, 0);
    fs.forEach((c, i) => {
      const fatia = (raios[i] / soma) * Math.PI * 2;
      const ang = a + fatia / 2;
      a += fatia;
      bolha(c, cx + Math.cos(ang) * dist, cy + 6 + Math.sin(ang) * dist, raios[i]);
    });
  };
  bolha(r, 200, 200, 186);
  return <Moldura estilo="bolhas" titulo={p.mapa.titulo}>{out}</Moldura>;
}
