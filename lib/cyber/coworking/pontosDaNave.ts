/**
 * Cyberespaço — os PONTOS DE INTERAÇÃO da nave inicial (PURO): onde ficam as telas que se usam com F.
 *
 * O engine não tinha lista de pontos (era um `if` por coisa). Cada fatia do coworking vivo acrescenta os seus aqui e o
 * engine pergunta "tem um ponto perto?" (components/cyber/engine `acaoPerto`). Coordenadas LOCAIS da nave mini
 * (lib/cyber/naveMini: +z = proa, x = estibordo), em metros.
 */
import { NAVE_MINI, type SkinMini } from "@/lib/cyber/naveMini";
import type { FatiaCoworking } from "./flags";

export type IdPonto = "skins" | "estudos" | "conselho";
export type PontoNave = {
  id: IdPonto;
  /** a fatia que liga este ponto */ fatia: FatiaCoworking;
  /** onde a pessoa fica de pé pra usar, e o alcance (m) */ x: number; z: number; r: number;
  /** o que o chip do F diz */ rotulo: string;
  /** a etiqueta que flutua em cima do ponto (curta); vazia = sem etiqueta */ titulo: string;
  /** a cor do anel no piso */ cor: number;
};

/** a MESA DO CONSELHO (components/cyber/coworking/MesaConselho): o centro, o raio do tampo e o raio dos três lugares.
 *  É uma projeção de luz (sem colisão): cabe na popa a bombordo, longe da chegada, do portal e da torre/planta */
export const MESA_CONSELHO = { x: -4.6, z: -9.4, raio: 0.95, lugares: 1.55 } as const;

/** o CONSELHO aparece dentro da nave? (dez/2026, o dono: "não precisa ser visto dentro da nave… é mais uma coisa de
 *  back-end, por enquanto") Fora da vista: a mesa, o ponto do F e os convites da Zaeon pra ir até lá. O que ele faz por
 *  trás segue igual. Pra voltar, a mesa precisa de OUTRO lugar: onde ela ficava agora passa a escada (lib/cyber/minhaNave) */
export const CONSELHO_NA_NAVE: boolean = false;

/** todos os pontos da nave nesta skin (ligados ou não) */
function todos(skin: SkinMini): PontoNave[] {
  return [
    // a TELA DE ESTUDOS: na Tron, de frente pra estação de terminais (bombordo); na Agradável, na frente da estante
    skin === "tron"
      ? { id: "estudos", fatia: "telas", x: -6.9, z: -2.6, r: 1.9, rotulo: "Estudos (terminal)", titulo: "ESTUDOS", cor: 0x9affd0 }
      : { id: "estudos", fatia: "telas", x: -7.6, z: -2.1, r: 1.6, rotulo: "Estudos (estante)", titulo: "ESTUDOS", cor: 0x2f9e6b },
    // a TELA DE SKINS: de pé entre as duas poltronas, de frente pro painel da cabine (igual nas duas skins)
    { id: "skins", fatia: "skins", x: 0, z: 12.9, r: 1.5, rotulo: "Skin da nave", titulo: "SKIN DA NAVE", cor: 0x45f0ff },
    // a MESA DO CONSELHO: uma mesa de luz na popa, a bombordo (o espelho da mesinha da copa) — igual nas duas skins
    { id: "conselho", fatia: "conselho", x: MESA_CONSELHO.x, z: MESA_CONSELHO.z, r: 2.6, rotulo: "Mesa do Conselho", titulo: "", cor: 0xb98cff }   // (sem etiqueta: a mesa tem o letreiro dela),
  ];
}

/** os pontos LIGADOS (pelas fatias) da nave nesta skin */
export function pontosDaNave(skin: SkinMini, ligadas: readonly FatiaCoworking[]): PontoNave[] {
  return todos(skin).filter((p) => ligadas.includes(p.fatia) && (p.id !== "conselho" || CONSELHO_NA_NAVE));
}

/** o ponto ao alcance de quem está em `l` (local da nave): o mais perto dentro do raio dele; nenhum → null */
export function pontoPerto(l: { x: number; z: number }, pontos: readonly PontoNave[]): PontoNave | null {
  let melhor: PontoNave | null = null, dMelhor = Infinity;
  for (const p of pontos) { const d = Math.hypot(l.x - p.x, l.z - p.z); if (d <= p.r && d < dMelhor) { melhor = p; dMelhor = d; } }
  return melhor;
}

/** onde a conversa com a Zaeon já mora (o centro) — os pontos novos não podem cair em cima dela */
export const ZAEON_NO_CENTRO = { x: NAVE_MINI.roda.x, z: 0.3, r: 3 } as const;
