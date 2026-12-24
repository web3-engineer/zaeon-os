"use client";
/**
 * Grafo vivo — no estilo do graphify: a árvore em volta do centro, e as RELAÇÕES do mapa (quem usa quem, quem liga
 * em quem) como curvas âmbar tracejadas que correm. Mostra a arquitetura, não só as pastas.
 */
import { cortar, montarArvore } from "@/lib/estudo/mapa/mapa";
import { C, tom } from "../../estilo";
import { corDoEstado } from "../cores";
import { classeAgora, contorno, f, Moldura, No, Vazio, type PropsEstilo } from "./comum";
import { arvoreRadial, emOrdem } from "./layout";

export default function Grafo(p: PropsEstilo) {
  const r = montarArvore(p.mapa);
  if (!r || !r.filhos.length) return <Moldura estilo="grafo" titulo={p.mapa.titulo}><Vazio /></Moldura>;
  const pos = arvoreRadial(r, { cx: 200, cy: 196, raio: 158 });
  const todos = emOrdem(r);
  return (
    <Moldura estilo="grafo" titulo={p.mapa.titulo}>
      {todos.flatMap((n) => n.filhos.map((c) => {
        const a = pos.get(n.id)!, b = pos.get(c.id)!;
        return <line key={`${n.id}>${c.id}`} x1={f(a.x)} y1={f(a.y)} x2={f(b.x)} y2={f(b.y)} stroke={tom(C.traco, 30)} strokeWidth={1.1} />;
      }))}
      {p.mapa.relacoes.map((rel, i) => {
        const a = pos.get(rel.de), b = pos.get(rel.para);
        if (!a || !b) return null;
        const mx = (a.x + b.x) / 2 * 0.6 + 200 * 0.4, my = (a.y + b.y) / 2 * 0.6 + 196 * 0.4;
        return <path key={`rel${i}`} d={`M${f(a.x)} ${f(a.y)} Q${f(mx)} ${f(my)} ${f(b.x)} ${f(b.y)}`} fill="none" stroke={C.ambar} strokeWidth={1.2} className="z-mapa-corre" opacity={0.75} />;
      })}
      {todos.map((n) => {
        const a = pos.get(n.id)!;
        const raio = n === r ? 16 : n.filhos.length ? 10 : 5 + Math.min(Math.max(n.peso, 1), 3) * 1.4;
        const ct = contorno(n, p);
        return (
          <No key={n.id} no={n} p={p}>
            <circle cx={f(a.x)} cy={f(a.y)} r={f(raio)} fill={C.folha} stroke={n.filhos.length && p.selecionado !== n.id ? corDoEstado(n.estado) : ct.stroke} strokeWidth={ct.strokeWidth + 0.4} />
            <circle cx={f(a.x)} cy={f(a.y)} r={f(raio * 0.45)} fill={corDoEstado(n.estado)} className={classeAgora(n)} />
            <text x={f(a.x)} y={f(a.y + raio + 9)} fontSize={7} textAnchor="middle" fill={C.tinta}>{cortar(n.nome, 14)}</text>
          </No>
        );
      })}
    </Moldura>
  );
}
