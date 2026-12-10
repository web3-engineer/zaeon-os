"use client";
/**
 * Linha do tempo — uma linha por ramo de cima, as colunas Fundamento · Prova · Produto · Final e a marca de "hoje".
 * Cada folha é uma barra: o que foi feito fica antes de hoje, o que está sendo feito cruza o hoje, o que falta vem
 * depois, o que falhou fica parado na Prova. A altura cresce com o número de folhas.
 */
import type { ReactElement } from "react";
import { cortar, folhas, montarArvore } from "@/lib/estudo/mapa/mapa";
import type { EstadoNo } from "@/lib/estudo/mapa/tipos";
import { C } from "../../estilo";
import { corDoEstado } from "../cores";
import { classeAgora, contorno, f, H, Moldura, No, Vazio, W, type PropsEstilo } from "./comum";

const COLUNAS = ["Fundamento", "Prova", "Produto", "Final"];
const X0 = 92, HOJE = 1.6, BARRA = 13;
/** onde a barra começa (em colunas), pelo estado; `i` espalha as irmãs */
const coluna = (e: EstadoNo, i: number): number => (e === "feito" ? (i % 3) * 0.45 : e === "falhou" ? 0.9 : e === "agora" ? 1.25 : 2 + (i % 3) * 0.55);

export default function Linha(p: PropsEstilo) {
  const r = montarArvore(p.mapa);
  if (!r || !r.filhos.length) return <Moldura estilo="linha" titulo={p.mapa.titulo}><Vazio /></Moldura>;
  const cw = (W - X0 - 10) / 4;
  const linhas = r.filhos.map((t) => ({ t, fs: folhas(t) }));
  const alturaDe = (n: number) => Math.max(30, n * (BARRA + 3) + 12);
  const altura = Math.max(H, 40 + linhas.reduce((s, l) => s + alturaDe(l.fs.length), 0));
  const out: ReactElement[] = [];
  let y = 36;
  for (const { t, fs } of linhas) {
    const h = alturaDe(fs.length);
    out.push(
      <No key={t.id} no={t} p={p}>
        <line x1={8} y1={f(y + h)} x2={W - 8} y2={f(y + h)} stroke="rgba(127,224,255,.08)" />
        <text x={10} y={f(y + h / 2 + 3)} fontSize={8.5} fill={p.selecionado === t.id ? C.ambar : C.tinta}>{cortar(t.nome, 13)}</text>
      </No>,
    );
    fs.forEach((a, j) => {
      const c = coluna(a.estado, j);
      const x = X0 + c * cw;
      const w = Math.min(cw * (a.estado === "agora" ? 0.75 : 0.62 + Math.min(Math.max(a.peso, 1), 3) * 0.12), W - x - 6);
      const yy = y + 6 + j * (BARRA + 3);
      const ct = contorno(a, p);
      out.push(
        <No key={a.id} no={a} p={p}>
          <rect x={f(x)} y={f(yy)} width={f(w)} height={BARRA} rx={3} fill={corDoEstado(a.estado)} fillOpacity={0.4} stroke={ct.stroke} strokeWidth={ct.strokeWidth * 0.8} className={classeAgora(a)} />
          <text x={f(x + 5)} y={f(yy + 9)} fontSize={7} fill={C.tinta}>{cortar(a.nome, Math.max(3, Math.floor((w - 8) / 4.4)))}</text>
        </No>,
      );
    });
    y += h;
  }
  return (
    <Moldura estilo="linha" titulo={p.mapa.titulo} altura={altura}>
      {COLUNAS.map((c, i) => (
        <g key={c}>
          <line x1={f(X0 + cw * i)} y1={28} x2={f(X0 + cw * i)} y2={f(altura - 6)} stroke="rgba(127,224,255,.12)" />
          <text x={f(X0 + cw * i + cw / 2)} y={20} fontSize={8} textAnchor="middle" fill={C.suave}>{c}</text>
        </g>
      ))}
      <line x1={f(X0 + cw * HOJE)} y1={28} x2={f(X0 + cw * HOJE)} y2={f(altura - 6)} stroke={C.ambar} strokeDasharray="4 4" />
      <text x={f(X0 + cw * HOJE + 4)} y={36} fontSize={7.5} fill={C.ambar}>hoje</text>
      {out}
    </Moldura>
  );
}
