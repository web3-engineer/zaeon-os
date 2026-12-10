"use client";
/**
 * Circuito — o estilo padrão, da mesma família das engrenagens da sala: quem tem filhos é uma ENGRENAGEM, as folhas
 * são CHIPS, ligados por fios de circuito com cotovelo chanfrado. Fio pontilhado = ainda falta (ou falhou); fio do
 * que está sendo feito agora corre. A altura cresce com o número de folhas (18 px por linha), e o SVG rola.
 */
import { caminhoEngrenagem } from "@/lib/estudo/engrenagens";
import { cortar, folhas, montarArvore, profundidade } from "@/lib/estudo/mapa/mapa";
import { C } from "../../estilo";
import { corDoEstado } from "../cores";
import { classeAgora, contorno, f, Moldura, No, Vazio, W, type PropsEstilo } from "./comum";
import { arvoreArrumada, emOrdem } from "./layout";

const LINHA = 18, CHIP_MAX = 128;

export default function Circuito(p: PropsEstilo) {
  const r = montarArvore(p.mapa);
  if (!r || !r.filhos.length) return <Moldura estilo="circuito" titulo={p.mapa.titulo}><Vazio /></Moldura>;
  const D = Math.max(profundidade(r), 1);
  const altura = Math.max(400, folhas(r).length * LINHA + 24);
  const passoX = (W - 40 - CHIP_MAX) / D;
  const pos = arvoreArrumada(r, { x0: 22, passoX, y0: 12, y1: altura - 12 });
  const fios: JSX.Element[] = [];
  const nos: JSX.Element[] = [];
  for (const n of emOrdem(r)) {
    const a = pos.get(n.id)!;
    for (const c of n.filhos) {
      const b = pos.get(c.id)!;
      const x1 = a.x + 11, xm = b.x - 16, s = Math.sign(b.y - a.y), alvo = c.filhos.length ? b.x - 11 : b.x;
      const d = Math.abs(b.y - a.y) < 10
        ? `M${f(x1)} ${f(a.y)} L${f(alvo)} ${f(b.y)}`
        : `M${f(x1)} ${f(a.y)} L${f(xm - 6)} ${f(a.y)} L${f(xm)} ${f(a.y + s * 6)} L${f(xm)} ${f(b.y - s * 6)} L${f(xm + 6)} ${f(b.y)} L${f(alvo)} ${f(b.y)}`;
      const tracejado = c.estado === "falta" || c.estado === "falhou";
      fios.push(<path key={`${n.id}>${c.id}`} d={d} fill="none" stroke={corDoEstado(c.estado)} strokeWidth={1.3}
        strokeDasharray={tracejado ? "3 3" : undefined} className={c.estado === "agora" ? "z-mapa-corre" : undefined} opacity={0.9} />);
    }
    const ct = contorno(n, p);
    if (n.filhos.length) {
      nos.push(
        <No key={n.id} no={n} p={p}>
          <g transform={`translate(${f(a.x)} ${f(a.y)})`}>
            <path d={caminhoEngrenagem(n === r ? 12 : 10, n === r ? 12 : 10)} fill={C.folha} stroke={p.selecionado === n.id ? C.ambar : corDoEstado(n.estado)} strokeWidth={p.selecionado === n.id ? 2.6 : 1.6} className={classeAgora(n)} />
            <circle r={2.6} fill={corDoEstado(n.estado)} />
          </g>
          <text x={f(a.x + 15)} y={f(a.y - 7)} fontSize={9} fill={C.tinta}>{cortar(n.nome, 18)}</text>
        </No>,
      );
    } else {
      const w = Math.min(CHIP_MAX, W - a.x - 6), h = Math.min(15, LINHA - 3);
      nos.push(
        <No key={n.id} no={n} p={p}>
          <rect x={f(a.x)} y={f(a.y - h / 2)} width={f(w)} height={f(h)} rx={3} fill={C.folha} stroke={ct.stroke} strokeWidth={ct.strokeWidth} className={classeAgora(n)} />
          <circle cx={f(a.x + 7)} cy={f(a.y)} r={3} fill={corDoEstado(n.estado)} />
          <text x={f(a.x + 14)} y={f(a.y + 3)} fontSize={8} fill={C.tinta}>{cortar(n.nome, Math.max(4, Math.floor((w - 18) / 5)))}</text>
        </No>,
      );
    }
  }
  return (
    <Moldura estilo="circuito" titulo={p.mapa.titulo} altura={altura}>
      {fios}
      {nos}
    </Moldura>
  );
}
