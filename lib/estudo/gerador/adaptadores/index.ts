/** o adaptador de cada domínio. Domínio novo = um arquivo novo aqui; nada mais muda. */
import type { Adaptador, Dominio } from "../tipos";
import codigo from "./codigo";
import geral from "./geral";
import hardware from "./hardware";
import pesquisa from "./pesquisa";
import projeto from "./projeto";
import saude from "./saude";

const ADAPTADORES: Record<Dominio, Adaptador> = { codigo, hardware, saude, pesquisa, projeto, geral };

export const adaptadorDe = (d: Dominio): Adaptador => ADAPTADORES[d] ?? geral;
