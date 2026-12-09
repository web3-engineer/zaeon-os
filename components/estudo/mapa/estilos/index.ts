/**
 * components/estudo/mapa/estilos — o índice dos estilos de desenho do mapa. Um estilo novo = um componente
 * `(PropsEstilo) => SVG` registrado aqui; nada mais muda (nem o mapa, nem o seletor).
 */
import type { ComponentType } from "react";
import Aneis from "./Aneis";
import Bolhas from "./Bolhas";
import Circuito from "./Circuito";
import Constelacao from "./Constelacao";
import Engrenagens from "./Engrenagens";
import Grafo from "./Grafo";
import Linha from "./Linha";
import Torres from "./Torres";
import type { EstiloMapa, PropsEstilo } from "./comum";

export type { EstiloMapa, PropsEstilo } from "./comum";

export const ORDEM_ESTILOS: EstiloMapa[] = ["engrenagens", "circuito", "bolhas", "aneis", "grafo", "torres", "linha", "constelacao"];

export const ESTILOS: Record<EstiloMapa, { nome: string; Desenho: ComponentType<PropsEstilo> }> = {
  engrenagens: { nome: "Engrenagens", Desenho: Engrenagens },
  circuito: { nome: "Circuito", Desenho: Circuito },
  bolhas: { nome: "Bolhas", Desenho: Bolhas },
  aneis: { nome: "Anéis", Desenho: Aneis },
  grafo: { nome: "Grafo vivo", Desenho: Grafo },
  torres: { nome: "Torres isométricas", Desenho: Torres },
  linha: { nome: "Linha do tempo", Desenho: Linha },
  constelacao: { nome: "Constelação", Desenho: Constelacao },
};

export const ehEstilo = (x: unknown): x is EstiloMapa => typeof x === "string" && (ORDEM_ESTILOS as string[]).includes(x);
