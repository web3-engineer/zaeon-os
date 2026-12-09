"use client";
/**
 * Engrenagens — a LINHA DO TEMPO do estudo feita de engrenagens (pedido do dono, 09/12): uma ESPINHA de energia desce
 * do título até a chegada (o projeto final). Cada ramo de cima (fase / módulo) é uma engrenagem grande na espinha, com o
 * número dentro e o progresso ao lado; cada lição é uma engrenagem menor ligada à espinha; cada ponto a estudar é um
 * chip ligado à engrenagem da lição por um fio de circuito (cotovelo chanfrado, como as engrenagens da árvore #943).
 *
 * Energia: o fio que chega num nó tem a cor do estado dele. Feito = aceso, com faíscas descendo devagar; agora = âmbar,
 * faíscas rápidas e um halo que pulsa; falta / falhou = pontilhado, parado. Engrenagem feita gira devagar, a do agora
 * gira rápido, a que falta fica parada; vizinhas giram em sentidos opostos (parece engrenado).
 * Tudo para com prefers-reduced-motion e com a aba escondida (as classes de components/estudo/estilo.ts).
 * A altura cresce com o estudo (o SVG rola); nada de WebGL nem filtro de blur (a sala fica aberta por horas).
 */
import type { ReactElement } from "react";
import { caminhoEngrenagem } from "@/lib/estudo/engrenagens";
import { cortar, folhas, montarArvore } from "@/lib/estudo/mapa/mapa";
import type { EstadoNo, NoArvore } from "@/lib/estudo/mapa/tipos";
import { C, LETRA } from "../../estilo";
import { corDoEstado } from "../cores";
import { classeAgora, contorno, f, H, Moldura, No, Vazio, W, type PropsEstilo } from "./comum";

/** x da espinha, das engrenagens das lições e de onde começam os chips */
const SX = 40, LX = 96, CX = 118;
const R_RAIZ = 14, R_FASE = 19, R_LICAO = 10;
const FASE_H = 50, LICAO_H = 28, PONTO_H = 17, RESPIRO = 14, CHIP_H = 13;

const aceso = (e: EstadoNo): boolean => e === "feito" || e === "agora";
/** a faísca: mais clara que o fio, para correr por cima dele */
const FAISCA: Partial<Record<EstadoNo, string>> = { feito: "#eafff3", agora: "#fff3c4" };

function classeGiro(e: EstadoNo, inverso: boolean): string {
  const v = inverso ? " z-gira-inverso" : "";
  return e === "feito" ? `z-gira z-gira-feita${v}` : e === "agora" ? `z-gira z-gira-agora${v}` : "z-gira";
}

/** todos os de baixo de um nó, em ordem, com o nível (0 = filho direto) */
const descendentes = (n: NoArvore, nivel = 0): { no: NoArvore; nivel: number }[] =>
  n.filhos.flatMap((c) => [{ no: c, nivel }, ...descendentes(c, nivel + 1)]);

/** um fio de energia: o halo (aceso), o fio, e as faíscas correndo por cima (aceso) */
function fio(key: string, d: string, estado: EstadoNo, grosso = false): ReactElement {
  const cor = corDoEstado(estado), w = grosso ? 2.4 : 1.4, ligado = aceso(estado);
  return (
    <g key={key} aria-hidden>
      {ligado && <path d={d} fill="none" stroke={cor} strokeWidth={w + (grosso ? 5 : 3)} strokeOpacity={0.14} strokeLinecap="round" strokeLinejoin="round" />}
      <path d={d} fill="none" stroke={cor} strokeWidth={w} strokeLinejoin="round" strokeDasharray={ligado ? undefined : "3 3"} opacity={ligado ? 0.95 : 0.8} />
      {ligado && (
        <path d={d} fill="none" stroke={FAISCA[estado]} strokeWidth={w + 1} strokeLinecap="round" strokeLinejoin="round"
          className={estado === "agora" ? "z-mapa-faisca z-mapa-faisca-rapida" : "z-mapa-faisca"} />
      )}
    </g>
  );
}

/** uma engrenagem parada no lugar, girando por dentro; o halo pulsa no agora */
function Engrenagem({ x, y, r, dentes, estado, inverso, selecionada, miolo }: {
  x: number; y: number; r: number; dentes: number; estado: EstadoNo; inverso: boolean; selecionada: boolean; miolo?: ReactElement;
}) {
  const cor = corDoEstado(estado);
  return (
    <g transform={`translate(${f(x)} ${f(y)})`}>
      {aceso(estado) && <circle r={r + 5} fill={cor} fillOpacity={0.1} />}
      {estado === "agora" && <circle r={r + 4} fill="none" stroke={C.ambar} strokeWidth={1} className="z-mapa-pulsa" />}
      <path d={caminhoEngrenagem(dentes, r)} fill={C.folha} stroke={selecionada ? C.ambar : cor} strokeWidth={selecionada ? 2.6 : 1.5}
        strokeLinejoin="round" className={classeGiro(estado, inverso)} />
      <circle r={r * 0.5} fill="none" stroke={cor} strokeOpacity={0.45} strokeWidth={0.8} />
      {miolo ?? <circle r={r * 0.22} fill={cor} />}
    </g>
  );
}

export default function Engrenagens(p: PropsEstilo) {
  const r = montarArvore(p.mapa);
  if (!r || !r.filhos.length) return <Moldura estilo="engrenagens" titulo={p.mapa.titulo}><Vazio /></Moldura>;

  const espinha: ReactElement[] = [];
  const ramos: ReactElement[] = [];
  const nos: ReactElement[] = [];
  /** onde a espinha parou (o y e o raio do que está nela), para ligar o próximo */
  let ultimo = { y: 28, r: R_RAIZ };
  const ligarEspinha = (id: string, y: number, rr: number, estado: EstadoNo) => {
    espinha.push(fio(`e>${id}`, `M${SX} ${f(ultimo.y + ultimo.r)} L${SX} ${f(y - rr)}`, estado, true));
    ultimo = { y, r: rr };
  };

  // a raiz: o título do estudo no topo da espinha
  nos.push(
    <No key={r.id} no={r} p={p}>
      <Engrenagem x={SX} y={28} r={R_RAIZ} dentes={10} estado={r.estado} inverso={false} selecionada={p.selecionado === r.id} />
      <text x={SX + 24} y={26} fontSize={12} fontWeight={700} fill={p.selecionado === r.id ? C.ambar : C.tinta} style={{ fontFamily: LETRA }}>{cortar(r.nome, 40)}</text>
      <text x={SX + 24} y={38} fontSize={7} letterSpacing={1.4} fill={C.apagado}>LINHA DO TEMPO DO ESTUDO</text>
    </No>,
  );

  let y = 28 + R_RAIZ + 22;
  r.filhos.forEach((fase, i) => {
    // a fase: engrenagem grande NA espinha, o número dentro, o nome e o progresso ao lado
    const fy = y + R_FASE;
    ligarEspinha(fase.id, fy, R_FASE, fase.estado);
    const fs = folhas(fase), feitos = fs.filter((x) => x.estado === "feito").length, total = fs.length;
    const sel = p.selecionado === fase.id;
    nos.push(
      <No key={fase.id} no={fase} p={p}>
        <Engrenagem x={SX} y={fy} r={R_FASE} dentes={12} estado={fase.estado} inverso={i % 2 === 1} selecionada={sel}
          miolo={<g><circle r={8} fill={C.fundo} stroke={corDoEstado(fase.estado)} strokeWidth={0.8} /><text y={3.2} fontSize={9} fontWeight={700} textAnchor="middle" fill={C.tinta} style={{ fontFamily: LETRA }}>{i + 1}</text></g>} />
        <text x={SX + 28} y={f(fy - 6)} fontSize={6.5} letterSpacing={1.6} fill={corDoEstado(fase.estado)}>{`FASE ${i + 1}`}</text>
        <text x={SX + 28} y={f(fy + 7)} fontSize={11} fontWeight={600} fill={sel ? C.ambar : C.tinta} style={{ fontFamily: LETRA }}>{cortar(fase.nome, 34)}</text>
        <g aria-hidden>
          <text x={W - 10} y={f(fy - 4)} fontSize={8} textAnchor="end" fill={C.suave}>{`${feitos}/${total}`}</text>
          <rect x={W - 74} y={f(fy + 2)} width={64} height={3} rx={1.5} fill="rgba(127,224,255,.12)" />
          <rect x={W - 74} y={f(fy + 2)} width={f(total ? (64 * feitos) / total : 0)} height={3} rx={1.5} fill={C.verde} />
        </g>
      </No>,
    );
    y += FASE_H;

    // as lições: engrenagem menor, ligada à espinha por um ramo; os pontos dela penduram num barramento
    fase.filhos.forEach((licao, j) => {
      const ly = y + 12;
      ligarEspinha(licao.id, ly, 0, licao.estado);
      ramos.push(fio(`r>${licao.id}`, `M${SX} ${f(ly)} L${LX - R_LICAO} ${f(ly)}`, licao.estado));
      ramos.push(<circle key={`j>${licao.id}`} aria-hidden cx={SX} cy={f(ly)} r={2.4} fill={corDoEstado(licao.estado)} />);
      const lsel = p.selecionado === licao.id;
      nos.push(
        <No key={licao.id} no={licao} p={p}>
          <Engrenagem x={LX} y={ly} r={R_LICAO} dentes={9} estado={licao.estado} inverso={(i + j) % 2 === 0} selecionada={lsel} />
          <text x={LX + R_LICAO + 7} y={f(ly + 3.5)} fontSize={9.5} fontWeight={500} fill={lsel ? C.ambar : C.tinta} style={{ fontFamily: LETRA }}>{cortar(licao.nome, 50)}</text>
        </No>,
      );
      y += LICAO_H;

      let deY = ly + R_LICAO;
      for (const { no: ponto, nivel } of descendentes(licao)) {
        const py = y + PONTO_H / 2;
        const x0 = CX + nivel * 10;
        ramos.push(fio(`p>${ponto.id}`, `M${LX} ${f(deY)} L${LX} ${f(py - 5)} L${LX + 5} ${f(py)} L${f(x0)} ${f(py)}`, ponto.estado));
        deY = py - 5;
        const w = W - 8 - x0, ct = contorno(ponto, p);
        nos.push(
          <No key={ponto.id} no={ponto} p={p}>
            <rect x={f(x0)} y={f(py - CHIP_H / 2)} width={f(w)} height={CHIP_H} rx={3} fill={C.folha} stroke={ct.stroke} strokeWidth={ct.strokeWidth * 0.75} className={classeAgora(ponto)} />
            <circle cx={f(x0 + 7)} cy={f(py)} r={2.8} fill={corDoEstado(ponto.estado)} />
            <text x={f(x0 + 14)} y={f(py + 2.8)} fontSize={8} fill={ponto.estado === "falta" ? C.suave : C.tinta}>{cortar(ponto.nome, Math.max(4, Math.floor((w - 18) / 4.9)))}</text>
          </No>,
        );
        y += PONTO_H;
      }
      if (licao.filhos.length) y += 6;
    });
    y += RESPIRO;
  });

  // a chegada: o fim da espinha acende quando o estudo inteiro está feito
  const cy = y + 12, chegou = r.estado === "feito";
  ligarEspinha("chegada", cy, 10, chegou ? "feito" : "falta");
  const corFim = chegou ? C.verde : "rgba(232,246,255,.35)";
  const altura = Math.max(H, cy + 26);
  return (
    <Moldura estilo="engrenagens" titulo={p.mapa.titulo} altura={altura}>
      {espinha}
      {ramos}
      {nos}
      <g aria-hidden>
        <circle cx={SX} cy={f(cy)} r={10} fill="none" stroke={corFim} strokeWidth={1.4} />
        <circle cx={SX} cy={f(cy)} r={4.5} fill={corFim} className={chegou ? "z-mapa-pulsa" : undefined} />
        <text x={SX + 18} y={f(cy + 3.5)} fontSize={9} fill={corFim} style={{ fontFamily: LETRA }}>{chegou ? "Chegada — estudo concluído" : "Chegada"}</text>
      </g>
    </Moldura>
  );
}
