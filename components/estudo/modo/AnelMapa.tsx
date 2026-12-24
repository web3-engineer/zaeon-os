"use client";
/**
 * AnelMapa — o anel do estudo INTEIRO em miniatura, ao lado do feed: onde a pessoa está no percurso. A peça da lição enche
 * conforme os cards abrem, as feitas ficam acesas e o ponto pulsa em "você está aqui". `grande` (tela larga) é navegável;
 * o pequeno mora dentro do card do título e só ilustra.
 */
import type { KeyboardEvent } from "react";
import { fatiasDosModulos } from "@/lib/estudo/anel";
import type { NoEstudo } from "@/lib/estudo/tipos";
import { C } from "../estilo";
import { arco } from "../mapa/estilos/Aneis";
import { f } from "../mapa/estilos/comum";
import { corDaFase } from "./estilo";

export default function AnelMapa({ arvore, feitas, atual, quanto, grande = false, onLicao }: {
  arvore: readonly NoEstudo[]; feitas: ReadonlySet<string>; atual: string;
  /** 0..1 dos cards da lição atual já abertos */ quanto: number;
  grande?: boolean; onLicao?: (id: string) => void;
}) {
  const modulos = arvore.filter((m) => m.tipo === "modulo" && m.filhos.some((l) => l.tipo === "licao"));
  const licoesDe = modulos.map((m) => m.filhos.filter((l) => l.tipo === "licao"));
  const fatias = fatiasDosModulos(licoesDe.map((l) => l.length));
  const R1 = grande ? 96 : 84, R2 = 190, folga = grande ? 0.018 : 0.03;
  return (
    <svg viewBox="0 0 400 400" className="block h-full w-full overflow-visible" {...(grande ? { role: "group", "aria-label": "Onde você está no estudo" } : { "aria-hidden": true })}>
      {/* a base separa o anel do desenho do fundo */}
      {grande && <circle cx={200} cy={200} r={206} fill={C.fundo} fillOpacity={0.88} />}
      {modulos.map((m, i) => {
        const cor = corDaFase(i), { ini, span } = fatias[i]!, passo = span / licoesDe[i]!.length;
        return (
          <g key={m.id}>
            {grande && <path d={arco(72, 88, ini + folga, ini + span - folga)} fill={cor} fillOpacity={licoesDe[i]!.some((l) => l.id === atual) ? 0.75 : 0.22}><title>{m.titulo}</title></path>}
            {licoesDe[i]!.map((l, j) => {
              const a = ini + j * passo + folga / 2, b = ini + (j + 1) * passo - folga / 2, aqui = l.id === atual, feita = feitas.has(l.id), meio = (a + b) / 2;
              const ir = () => onLicao?.(l.id);
              return (
                <g key={l.id} data-mapa={l.id} data-aqui={aqui ? "" : undefined}
                  {...(grande ? { role: "button", tabIndex: 0, className: "z-licao", "aria-label": `Ir para ${l.titulo}${feita ? " (feita)" : ""}${aqui ? " (você está aqui)" : ""}`, onClick: ir,
                    onKeyDown: (e: KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); ir(); } } } : {})}>
                  <title>{l.titulo}</title>
                  <path d={arco(R1, R2, a, b)} fill={cor} fillOpacity={feita ? 0.72 : 0.16} stroke={cor} strokeOpacity={aqui ? 1 : 0.4} strokeWidth={aqui ? (grande ? 4 : 9) : 1.4} />
                  {aqui && !feita && <path d={arco(R1, R1 + (R2 - R1) * Math.max(0.04, Math.min(1, quanto)), a, b)} className="z-enche" fill={cor} fillOpacity={0.8} style={{ pointerEvents: "none" }} />}
                  {aqui && <circle cx={f(200 + Math.cos(meio) * 143)} cy={f(200 + Math.sin(meio) * 143)} r={grande ? 9 : 20} fill={C.tinta} className="z-mapa-pulsa" style={{ pointerEvents: "none" }} />}
                </g>
              );
            })}
          </g>
        );
      })}
    </svg>
  );
}
