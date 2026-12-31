"use client";
/**
 * AnelEstudo — a entrada da vista "Estudar": o desenho Anéis do mapa (./../mapa/estilos/Aneis) em movimento, com o Play
 * no centro. Anel de dentro = módulos; de fora = lições, com o nome dentro da peça. `cena` "fora" desmonta (as peças voam,
 * menos a `fica`, que vira o card) e "dentro" monta de novo, fase por fase, de baixo para cima.
 */
import type { CSSProperties, KeyboardEvent } from "react";
import { fatiasDosModulos, letraQueCabe, linhasDoNome } from "@/lib/estudo/anel";
import type { NoEstudo } from "@/lib/estudo/tipos";
import { C, LETRA } from "../estilo";
import { arco } from "../mapa/estilos/Aneis";
import { f } from "../mapa/estilos/comum";
import { corDaFase } from "./estilo";

const CX = 200, CY = 200, MIOLO = 60, F1 = 64, F2 = 102, L1 = 105, L2 = 190;
const graus = (r: number) => (r * 180) / Math.PI;
/** de pé: nenhum nome fica de cabeça para baixo */
const dePe = (g: number) => { const x = ((g % 360) + 360) % 360; return x > 90 && x <= 270 ? x - 180 : x; };
const tecla = (fn: () => void) => (e: KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fn(); } };

function Nome({ x, y, giro, linhas, tam, forte }: { x: number; y: number; giro: number; linhas: string[]; tam: number; forte?: boolean }) {
  return (
    <text transform={`translate(${f(x)} ${f(y)}) rotate(${f(giro)})`} textAnchor="middle" fontSize={f(tam)} fontWeight={forte ? 700 : 600} fill={C.tinta} style={{ pointerEvents: "none" }}>
      {linhas.map((l, i) => <tspan key={i} x={0} y={f((i - (linhas.length - 1) / 2) * tam * 1.12 + tam * 0.35)}>{l}</tspan>)}
    </text>
  );
}

export default function AnelEstudo({ titulo, arvore, feitas, atual, fica, cena, convite, acabou = null, onPlay, onLicao }: {
  /** a lição que acabou de ser concluída: a peça dela acende (e a fase, se fechou) */ acabou?: string | null;
  titulo: string; arvore: readonly NoEstudo[]; feitas: ReadonlySet<string>;
  /** onde a pessoa está (o pontinho) */ atual: string | null;
  /** a peça que não voa: é a que vira card */ fica: string | null;
  cena: "fora" | "dentro"; convite: string;
  onPlay: () => void; onLicao: (id: string) => void;
}) {
  const modulos = arvore.filter((m) => m.tipo === "modulo" && m.filhos.some((l) => l.tipo === "licao"));
  const licoesDe = modulos.map((m) => m.filhos.filter((l) => l.tipo === "licao"));
  const fatias = fatiasDosModulos(licoesDe.map((l) => l.length));
  const fora = cena === "fora";
  const total = licoesDe.reduce((s, l) => s + l.length, 0), prontas = licoesDe.flat().filter((l) => feitas.has(l.id)).length, tudo = total > 0 && prontas === total;
  const voa = (meio: number, longe: number, i: number) => ({ "--dx": `${f(Math.cos(meio) * longe)}px`, "--dy": `${f(Math.sin(meio) * longe)}px`, "--giro": `${i % 2 ? 9 : -9}deg`, "--i": i } as CSSProperties);
  let ordem = 0, voce: [number, number] | null = null;
  const nome = linhasDoNome(titulo, 15);
  const tamNome = letraQueCabe(nome, 96, 20, 9);
  return (
    <svg viewBox="0 0 400 400" role="group" aria-label={`Lições de ${titulo}`} aria-hidden={fora || undefined} data-cena={cena} data-tudo={tudo && acabou ? "" : undefined} className="z-anel block h-full w-full overflow-visible" style={{ fontFamily: LETRA }}>
      {modulos.map((m, i) => {
        const { ini, span } = fatias[i]!, cor = corDaFase(i), meio = ini + span / 2, r = (F1 + F2) / 2;
        const ls = licoesDe[i]!, passo = span / ls.length;
        const linhas = linhasDoNome(m.titulo, 18);
        const corda = 2 * r * Math.sin(Math.min(span, Math.PI) / 2) * 0.86;
        const idx = ordem++, fechou = ls.every((l) => feitas.has(l.id)), fechouAgora = fechou && ls.some((l) => l.id === acabou);
        return (
          <g key={m.id}>
            <g className="z-peca" style={voa(meio, 120, idx)}>
              <path d={arco(F1, F2, ini + 0.01, ini + span - 0.01)} fill={cor} fillOpacity={fechou ? 0.5 : 0.2} stroke={cor} strokeWidth={1.2} className={fechouAgora ? "z-acende" : undefined} data-fase-fechada={fechou ? "" : undefined} />
              <Nome x={CX + Math.cos(meio) * r} y={CY + Math.sin(meio) * r} giro={dePe(graus(meio) + 90)} linhas={linhas} tam={letraQueCabe(linhas, corda, 30, 8.5)} forte />
            </g>
            {ls.map((l, j) => {
              const a = ini + j * passo, mm = a + passo / 2, rm = (L1 + L2) / 2, feita = feitas.has(l.id);
              const ln = linhasDoNome(l.titulo), num = `${arvore.indexOf(m) + 1}.${m.filhos.indexOf(l) + 1}`;
              if (l.id === atual) voce = [CX + Math.cos(mm) * (L2 - 7), CY + Math.sin(mm) * (L2 - 7)];
              return (
                <g key={l.id} className="z-peca" data-peca={l.id} data-fica={l.id === fica ? "" : undefined} style={voa(mm, 150, ordem++)}>
                  <g className="z-licao" role="button" tabIndex={0} aria-label={`${num} ${l.titulo}${feita ? " (feita)" : l.id === atual ? " (você está aqui)" : ""}`}
                    onClick={() => onLicao(l.id)} onKeyDown={tecla(() => onLicao(l.id))}
                    style={{ "--hx": `${f(Math.cos(mm) * 6)}px`, "--hy": `${f(Math.sin(mm) * 6)}px` } as CSSProperties}>
                    <title>{l.titulo}</title>
                    <g className={feita ? (l.id === acabou ? "z-acende" : "z-acesa") : undefined} data-acabou={l.id === acabou ? "" : undefined}>
                      <path d={arco(L1, L2, a + 0.008, a + passo - 0.008)} fill={cor} fillOpacity={feita ? 0.62 : 0.26} stroke={cor} strokeWidth={1.2} />
                      <Nome x={CX + Math.cos(mm) * (rm - 2)} y={CY + Math.sin(mm) * (rm - 2)} giro={dePe(graus(mm))} linhas={feita && l.id !== acabou ? [...ln.slice(0, -1), `${ln.at(-1)} ✓`] : ln} tam={letraQueCabe(ln, 66, passo * rm * 0.8, 9)} />
                      {l.id === acabou && <path className="z-visto" pathLength={1} d={`M${f(CX + Math.cos(mm) * (L2 - 11) - 6)} ${f(CY + Math.sin(mm) * (L2 - 11))} l4 4.4 l8 -9`} fill="none" stroke={C.verde} strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" />}
                    </g>
                  </g>
                  {l.id === acabou && <path className="z-brilho" d={arco(L1, L2, a + 0.008, a + passo - 0.008)} fill="none" stroke={C.verde} strokeWidth={2.6} opacity={0} style={{ pointerEvents: "none" }} />}
                </g>
              );
            })}
          </g>
        );
      })}
      <g className="z-miolo">
        {/* o aro: quanto do estudo inteiro já foi, andando a cada lição */}
        <g data-aro={`${prontas}/${total}`} transform={`rotate(${f(graus(fatias[0]?.ini ?? 0))} ${CX} ${CY})`} fill="none" style={{ pointerEvents: "none" }}>
          <circle cx={CX} cy={CY} r={196} stroke={C.linha} strokeWidth={2.4} />
          <circle cx={CX} cy={CY} r={196} pathLength={1} strokeDasharray="1 1" className="z-aro" stroke={C.verde} strokeWidth={2.8} strokeOpacity={prontas ? 1 : 0} style={{ strokeDashoffset: total ? 1 - prontas / total : 1 }} />
        </g>
        {voce && <circle cx={f(voce[0])} cy={f(voce[1])} r={3.2} fill={C.tinta} className="z-mapa-pulsa" style={{ pointerEvents: "none" }} />}
        <g className="z-play" data-play="" role="button" tabIndex={0} aria-label={`${convite} ${titulo}`} onClick={onPlay} onKeyDown={tecla(onPlay)}>
          <circle cx={CX} cy={CY} r={MIOLO} fill={C.folha} stroke={C.fio} strokeWidth={1.4} />
          <circle cx={CX} cy={CY - 14} r={21} fill="none" stroke={C.traco} strokeWidth={1.2} className="z-onda" opacity={0} />
          {/* o Play: uma lente de vidro na cor do traço da sala (segue o tema e a skin), não mais o disco âmbar (pedido do
              dono, 30/12). O brilho vem de cima, à esquerda; o triângulo é claro, de cantos arredondados */}
          <defs>
            <radialGradient id="z-play-vidro" cx="34%" cy="26%" r="82%">
              <stop offset="0" style={{ stopColor: C.traco, stopOpacity: 0.62 }} />
              <stop offset="0.55" style={{ stopColor: C.realce, stopOpacity: 0.95 }} />
              <stop offset="1" style={{ stopColor: C.fundo }} />
            </radialGradient>
          </defs>
          <g className="z-disco">
            <circle cx={CX} cy={CY - 14} r={21} fill="url(#z-play-vidro)" stroke={C.traco} strokeWidth={1.6} />
            <circle cx={CX} cy={CY - 14} r={17.6} fill="none" stroke={C.tinta} strokeWidth={0.6} opacity={0.22} />
            <path d={`M${CX - 4.6} ${CY - 22.4} L${CX + 9.6} ${CY - 14} L${CX - 4.6} ${CY - 5.6}Z`} fill={C.tinta} stroke={C.tinta} strokeWidth={2.4} strokeLinejoin="round" />
          </g>
          <Nome x={CX} y={CY + 21} giro={0} linhas={nome} tam={tamNome} forte />
          <text className="hidden md:block" x={CX} y={CY + 40} textAnchor="middle" fontSize={5.6} fill={C.suave}>{convite}</text>
        </g>
      </g>
    </svg>
  );
}
