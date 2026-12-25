"use client";
/**
 * AnelMapa — o anel do estudo INTEIRO em miniatura, no canto do feed: onde a pessoa está no percurso. A peça da lição enche
 * conforme os cards abrem, as feitas ficam acesas e o ponto pulsa em "você está aqui". Só ilustra: trocar de lição é na
 * coluna das lições, e clicar no card do título volta ao anel grande.
 */
import { fatiasDosModulos } from "@/lib/estudo/anel";
import type { NoEstudo } from "@/lib/estudo/tipos";
import { C } from "../estilo";
import { arco } from "../mapa/estilos/Aneis";
import { f } from "../mapa/estilos/comum";
import { corDaFase } from "./estilo";

export default function AnelMapa({ arvore, feitas, atual, quanto }: {
  arvore: readonly NoEstudo[]; feitas: ReadonlySet<string>; atual: string;
  /** 0..1 dos cards da lição atual já abertos */ quanto: number;
}) {
  const modulos = arvore.filter((m) => m.tipo === "modulo" && m.filhos.some((l) => l.tipo === "licao"));
  const licoesDe = modulos.map((m) => m.filhos.filter((l) => l.tipo === "licao"));
  const fatias = fatiasDosModulos(licoesDe.map((l) => l.length));
  const R1 = 84, R2 = 190, folga = 0.03;
  return (
    <svg viewBox="0 0 400 400" className="block h-full w-full overflow-visible" aria-hidden>
      {modulos.map((m, i) => {
        const cor = corDaFase(i), { ini, span } = fatias[i]!, passo = span / licoesDe[i]!.length;
        return (
          <g key={m.id}>
            {licoesDe[i]!.map((l, j) => {
              const a = ini + j * passo + folga / 2, b = ini + (j + 1) * passo - folga / 2, aqui = l.id === atual, feita = feitas.has(l.id), meio = (a + b) / 2;
              return (
                <g key={l.id} data-mapa={l.id} data-aqui={aqui ? "" : undefined}>
                  <path d={arco(R1, R2, a, b)} fill={cor} fillOpacity={feita ? 0.72 : 0.16} stroke={cor} strokeOpacity={aqui ? 1 : 0.4} strokeWidth={aqui ? 9 : 1.4} />
                  {aqui && !feita && <path d={arco(R1, R1 + (R2 - R1) * Math.max(0.04, Math.min(1, quanto)), a, b)} className="z-enche" fill={cor} fillOpacity={0.8} />}
                  {aqui && <circle cx={f(200 + Math.cos(meio) * 143)} cy={f(200 + Math.sin(meio) * 143)} r={20} fill={C.tinta} className="z-mapa-pulsa" />}
                </g>
              );
            })}
          </g>
        );
      })}
    </svg>
  );
}
