"use client";
/**
 * AnelEstudo — a entrada da vista "Estudar": o anel do estudo em movimento, com o Play no centro. Anel de dentro = módulos
 * (uma faixa fina, o nome em curva); de fora = lições, com o nome dentro da peça. `cena` "fora" desmonta (as peças voam,
 * menos a `fica`, que vira o card) e "dentro" monta de novo, fase por fase, de baixo para cima.
 * Visual (dez/2026): peças SOLTAS de canto arredondado, com canais retos entre elas, a cor que cresce para a borda e um
 * filete de luz na borda de fora — a feita fica cheia, a que falta fica de vidro. As setas do teclado (e do controle de
 * uma TV) andam pelas lições.
 */
import { useId, type CSSProperties, type KeyboardEvent } from "react";
import { arcoRedondo, fatiasDosModulos, letraQueCabe, linhaDeArco, linhasDoNome } from "@/lib/estudo/anel";
import type { NoEstudo } from "@/lib/estudo/tipos";
import { C, LETRA } from "../estilo";
import { f } from "../mapa/estilos/comum";
import { corDaFase } from "./estilo";

const CX = 200, CY = 200, MIOLO = 58, F1 = 67, F2 = 90, L1 = 96, L2 = 188;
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
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  /** as setas andam pelas lições (teclado e controle de TV); do Play, a primeira seta cai na lição atual */
  const setas = (e: KeyboardEvent<SVGSVGElement>) => {
    const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!d) return;
    const pecas = [...e.currentTarget.querySelectorAll<SVGGElement>(".z-licao")];
    if (!pecas.length) return;
    const i = pecas.indexOf((e.target as Element).closest?.(".z-licao") as SVGGElement);
    e.preventDefault();
    (i < 0 ? pecas.find((x) => x.closest("[data-peca]")?.getAttribute("data-peca") === atual) ?? pecas[0] : pecas[(i + d + pecas.length) % pecas.length])?.focus?.();
  };
  const nome = linhasDoNome(titulo, 15);
  const tamNome = letraQueCabe(nome, 96, 20, 9);
  return (
    <svg viewBox="0 0 400 400" role="group" aria-label={`Lições de ${titulo}`} aria-hidden={fora || undefined} data-cena={cena} data-tudo={tudo && acabou ? "" : undefined} className="z-anel block h-full w-full overflow-visible" onKeyDown={setas} style={{ fontFamily: LETRA }}>
      <defs>
        {/* a cor cresce do miolo para a borda: de vidro (a que falta) e cheia (a feita). Uma dupla por cor de fase */}
        {[0, 1, 2, 3].map((i) => (
          <g key={i}>
            <radialGradient id={`${uid}v${i}`} gradientUnits="userSpaceOnUse" cx={CX} cy={CY} r={L2}>
              <stop offset={L1 / L2} style={{ stopColor: corDaFase(i), stopOpacity: 0.07 }} /><stop offset={1} style={{ stopColor: corDaFase(i), stopOpacity: 0.34 }} />
            </radialGradient>
            <radialGradient id={`${uid}c${i}`} gradientUnits="userSpaceOnUse" cx={CX} cy={CY} r={L2}>
              <stop offset={L1 / L2} style={{ stopColor: corDaFase(i), stopOpacity: 0.42 }} /><stop offset={1} style={{ stopColor: corDaFase(i), stopOpacity: 0.86 }} />
            </radialGradient>
          </g>
        ))}
      </defs>
      {modulos.map((m, i) => {
        const { ini, span } = fatias[i]!, cor = corDaFase(i), meio = ini + span / 2, r = (F1 + F2) / 2;
        const ls = licoesDe[i]!, passo = span / ls.length;
        // o nome da fase acompanha a curva; na metade de baixo o arco é desenhado ao contrário, para a letra ficar de pé
        const embaixo = Math.sin(meio) > 0.2, tamFase = letraQueCabe([m.titulo], r * span * 0.84, (F2 - F1) * 0.66 * 1.15, 10.5);
        const idx = ordem++, fechou = ls.every((l) => feitas.has(l.id)), fechouAgora = fechou && ls.some((l) => l.id === acabou);
        return (
          <g key={m.id}>
            <g className="z-peca" style={voa(meio, 120, idx)}>
              <path d={arcoRedondo(F1, F2, ini, ini + span, 4, 1.4)} fill={cor} fillOpacity={fechou ? 0.62 : 0.24} className={fechouAgora ? "z-acende" : undefined} data-fase-fechada={fechou ? "" : undefined} />
              <path d={linhaDeArco(F2 - 0.7, ini + 5 / F2, ini + span - 5 / F2)} fill="none" stroke={cor} strokeWidth={1.4} strokeLinecap="round" strokeOpacity={fechou ? 1 : 0.7} style={{ pointerEvents: "none" }} />
              <path id={`${uid}n${i}`} d={linhaDeArco(r + (embaixo ? tamFase * 0.36 : -tamFase * 0.36), ini + 0.03, ini + span - 0.03, !embaixo)} fill="none" />
              <text fontSize={f(tamFase)} fontWeight={700} fill={C.tinta} textAnchor="middle" style={{ pointerEvents: "none" }}><textPath href={`#${uid}n${i}`} startOffset="50%">{m.titulo}</textPath></text>
            </g>
            {ls.map((l, j) => {
              const a = ini + j * passo, mm = a + passo / 2, rm = (L1 + L2) / 2, feita = feitas.has(l.id), aqui = l.id === atual;
              const ln = linhasDoNome(l.titulo), num = `${arvore.indexOf(m) + 1}.${m.filhos.indexOf(l) + 1}`;
              const forma = arcoRedondo(L1, L2, a, a + passo, 6, 1.5);
              if (aqui) voce = [CX + Math.cos(mm) * (L2 - 8), CY + Math.sin(mm) * (L2 - 8)];
              return (
                <g key={l.id} className="z-peca" data-peca={l.id} data-fica={l.id === fica ? "" : undefined} style={voa(mm, 150, ordem++)}>
                  <g className="z-licao" role="button" tabIndex={0} aria-label={`${num} ${l.titulo}${feita ? " (feita)" : aqui ? " (você está aqui)" : ""}`}
                    onClick={() => onLicao(l.id)} onKeyDown={tecla(() => onLicao(l.id))}
                    style={{ "--hx": `${f(Math.cos(mm) * 6)}px`, "--hy": `${f(Math.sin(mm) * 6)}px` } as CSSProperties}>
                    <title>{l.titulo}</title>
                    <g className={feita ? (l.id === acabou ? "z-acende" : "z-acesa") : undefined} data-acabou={l.id === acabou ? "" : undefined}>
                      <path className="z-vidro" d={forma} fill={`url(#${uid}${feita ? "c" : "v"}${i % 4})`} stroke={cor} strokeWidth={aqui && !feita ? 1.5 : 0.5} strokeOpacity={aqui && !feita ? 0.95 : 0.3} />
                      {/* o filete de luz na borda de fora */}
                      <path className="z-filete" d={linhaDeArco(L2 - 1.1, a + 8 / L2, a + passo - 8 / L2)} fill="none" stroke={cor} strokeWidth={feita ? 2.2 : 1.6} strokeLinecap="round" strokeOpacity={feita ? 1 : 0.62} />
                      <Nome x={CX + Math.cos(mm) * (rm - 2)} y={CY + Math.sin(mm) * (rm - 2)} giro={dePe(graus(mm))} linhas={feita && l.id !== acabou ? [...ln.slice(0, -1), `${ln.at(-1)} ✓`] : ln} tam={letraQueCabe(ln, 68, passo * rm * 0.8, 9)} />
                      {l.id === acabou && <path className="z-visto" pathLength={1} d={`M${f(CX + Math.cos(mm) * (L2 - 13) - 6)} ${f(CY + Math.sin(mm) * (L2 - 13))} l4 4.4 l8 -9`} fill="none" stroke={C.verde} strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" />}
                    </g>
                  </g>
                  {l.id === acabou && <path className="z-brilho" d={forma} fill="none" stroke={C.verde} strokeWidth={2.6} opacity={0} style={{ pointerEvents: "none" }} />}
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
          <circle cx={CX} cy={CY} r={MIOLO} fill={C.folha} stroke={C.fio} strokeWidth={1.2} />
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
