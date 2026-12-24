"use client";
/**
 * Anéis — explosão solar: a raiz no centro (com o % provado), cada nível um anel, o tamanho de cada fatia pelo peso.
 * As folhas levam o nome do lado de fora do anel delas.
 */
import type { ReactElement } from "react";
import { cortar, folhas, montarArvore, profundidade } from "@/lib/estudo/mapa/mapa";
import type { NoArvore } from "@/lib/estudo/mapa/tipos";
import { C } from "../../estilo";
import { corDoEstado } from "../cores";
import { classeAgora, contorno, f, Moldura, No, Vazio, type PropsEstilo } from "./comum";

const CX = 200, CY = 200, R0 = 50, R1 = 160;

/** uma fatia de anel (também usada pela vista "Estudar") */
export function arco(r1: number, r2: number, a: number, b: number): string {
  const span = Math.min(b - a, Math.PI * 2 - 0.002);
  const fim = a + span, grande = span > Math.PI ? 1 : 0;
  const p = (rr: number, an: number) => `${f(CX + Math.cos(an) * rr)} ${f(CY + Math.sin(an) * rr)}`;
  return `M${p(r1, a)} L${p(r2, a)} A${f(r2)} ${f(r2)} 0 ${grande} 1 ${p(r2, fim)} L${p(r1, fim)} A${f(r1)} ${f(r1)} 0 ${grande} 0 ${p(r1, a)}Z`;
}

export default function Aneis(p: PropsEstilo) {
  const r = montarArvore(p.mapa);
  if (!r || !r.filhos.length) return <Moldura estilo="aneis" titulo={p.mapa.titulo}><Vazio /></Moldura>;
  const D = Math.max(profundidade(r), 1);
  const banda = (R1 - R0) / D;
  const fs = folhas(r);
  const provado = Math.round((fs.filter((x) => x.estado === "feito").length / fs.length) * 100);
  const out: ReactElement[] = [];
  const ir = (n: NoArvore, nivel: number, a0: number, span: number) => {
    let a = a0;
    for (const c of n.filhos) {
      const s = (Math.max(c.pesoTotal, 1) / Math.max(n.pesoTotal, 1)) * span;
      const r1 = R0 + (nivel - 1) * banda + 2, r2 = R0 + nivel * banda;
      const ct = contorno(c, p);
      const meio = a + s / 2, rm = (r1 + r2) / 2;
      const folha = !c.filhos.length;
      const cos = Math.cos(meio);
      out.push(
        <No key={c.id} no={c} p={p}>
          <path d={arco(r1, r2, a + 0.006, a + s - 0.006)} fill={corDoEstado(c.estado)} fillOpacity={0.34} stroke={ct.stroke} strokeWidth={ct.strokeWidth} className={classeAgora(c)} />
          {folha ? (
            <text x={f(CX + cos * (r2 + 7))} y={f(CY + Math.sin(meio) * (r2 + 7) + 3)} fontSize={7} textAnchor={cos > 0.2 ? "start" : cos < -0.2 ? "end" : "middle"} fill={C.tinta}>{cortar(c.nome, 14)}</text>
          ) : s * rm > 26 ? (
            <text x={f(CX + cos * rm)} y={f(CY + Math.sin(meio) * rm + 3)} fontSize={7.5} textAnchor="middle" fill={C.tinta}>{cortar(c.nome, Math.max(3, Math.floor((s * rm) / 5.5)))}</text>
          ) : null}
        </No>,
      );
      ir(c, nivel + 1, a, s);
      a += s;
    }
  };
  ir(r, 1, -Math.PI / 2, Math.PI * 2);
  const ct = contorno(r, p);
  return (
    <Moldura estilo="aneis" titulo={p.mapa.titulo}>
      <No no={r} p={p}>
        <circle cx={CX} cy={CY} r={R0 - 4} fill={C.folha} stroke={ct.stroke} strokeWidth={ct.strokeWidth} />
        <text x={CX} y={CY - 2} fontSize={8.5} textAnchor="middle" fill={C.tinta}>{cortar(r.nome, 16)}</text>
        <text x={CX} y={CY + 11} fontSize={7.5} textAnchor="middle" fill={C.suave}>{provado}% provado</text>
      </No>
      {out}
    </Moldura>
  );
}
