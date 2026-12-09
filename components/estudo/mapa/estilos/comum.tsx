"use client";
/**
 * components/estudo/mapa/estilos/comum — o que todo estilo de desenho divide: as props, a moldura SVG (400×400),
 * o nó clicável (com o nome inteiro no <title>), o aviso de mapa vazio e o arredondamento que nunca deixa NaN no SVG.
 */
import type { KeyboardEvent, ReactNode } from "react";
import type { MapaEstudo, NoArvore } from "@/lib/estudo/mapa/tipos";
import { C, MONO } from "../../estilo";

export type EstiloMapa = "engrenagens" | "circuito" | "bolhas" | "aneis" | "grafo" | "torres" | "linha" | "constelacao";

export type PropsEstilo = {
  mapa: MapaEstudo;
  corDoAutor: (autorId?: string) => string;
  selecionado?: string | null;
  onNo?: (id: string) => void;
};

export const W = 400, H = 400;

/** número seguro pro SVG: 1 casa, e NaN/Infinity viram 0 */
export const f = (n: number): number => (Number.isFinite(n) ? Math.round(n * 10) / 10 : 0);

/** `altura` > H: o desenho fica mais alto que largo (muitas folhas) e quem está em volta rola.
 *  role=group (não img): "img" deixaria os nós (role=button) invisíveis pro leitor de tela */
export function Moldura({ estilo, titulo, altura = H, children }: { estilo: EstiloMapa; titulo: string; altura?: number; children: ReactNode }) {
  const alto = altura > H;
  return (
    <svg viewBox={`0 0 ${W} ${f(altura)}`} role="group" aria-label={`Mapa: ${titulo}`} data-estilo={estilo}
      className={alto ? "block w-full" : "block h-full w-full"} style={{ fontFamily: MONO }}>
      {children}
    </svg>
  );
}

export function Vazio() {
  return <text x={W / 2} y={H / 2} textAnchor="middle" fontSize={12} fill={C.apagado}>Nada para desenhar ainda</text>;
}

/** um nó do desenho: clicável (mouse e Enter/Espaço), focável, com o nome inteiro no <title> */
export function No({ no, p, children }: { no: NoArvore; p: PropsEstilo; children: ReactNode }) {
  const tecla = (e: KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); p.onNo?.(no.id); }
  };
  return (
    <g data-no={no.id} tabIndex={0} role="button" aria-label={no.nome} onClick={() => p.onNo?.(no.id)} onKeyDown={tecla}
      className={no.gerando ? "z-mapa-no z-gerando" : "z-mapa-no"} style={{ cursor: p.onNo ? "pointer" : "default", outline: "none" }}>
      <title>{no.nome}</title>
      {children}
    </g>
  );
}

/** a cor do contorno: âmbar grosso no selecionado; senão a cor de quem fez */
export const contorno = (no: NoArvore, p: PropsEstilo): { stroke: string; strokeWidth: number } =>
  p.selecionado === no.id ? { stroke: C.ambar, strokeWidth: 3 } : { stroke: p.corDoAutor(no.autorId), strokeWidth: 1.8 };

export const classeAgora = (no: NoArvore): string | undefined => (no.estado === "agora" ? "z-mapa-pulsa" : undefined);
