/**
 * lib/montagem/tipos — a MONTAGEM de eletrônica que a lição mostra no palco: as peças na bancada e os fios entre os
 * pinos. É o conteúdo do arquivo da lição com ref.kind "montagem". A IA só diz QUAIS peças (do catálogo fechado,
 * ./pecas) e O QUE liga em quê; onde cada peça fica e o caminho dos fios são nossos (./arranjo).
 */
import { TAGS, type TipoDePeca } from "./pecas";

export const KIND_MONTAGEM = "montagem";

export type PecaDaMontagem = {
  /** o nome curto com que as ligações falam dela: "uno", "led1" */ id: string;
  tipo: TipoDePeca;
  /** como aparece na bancada, em português */ nome: string;
  /** LED: a cor da luz (já no nome que o desenho entende) */ cor?: string;
  /** resistor: o valor em ohms (as faixas saem dele) */ valor?: number;
};
/** uma ponta é "id:pino" (o pino como o catálogo escreve) */
export type Ligacao = { de: string; para: string; /** a cor do fio, já em hexadecimal */ cor: string };
/** um ponto da lição em que a bancada chama a atenção para algumas peças */
export type PassoDaMontagem = { trecho: string; pecas: string[] };
export type DadosDaMontagem = { pecas: PecaDaMontagem[]; ligacoes: Ligacao[]; explica?: string; passos?: PassoDaMontagem[] };

/** o nome que vai embaixo da peça na bancada: o resistor leva o valor */
export const rotuloDaPeca = (p: PecaDaMontagem): string => `${p.nome}${p.valor ? ` ${p.valor >= 1000 ? `${p.valor / 1000} kΩ` : `${p.valor} Ω`}` : ""}`;

/** o conteúdo de um arquivo é mesmo uma montagem que dá para desenhar? (vem do banco: nada garantido) */
export function ehDadosDaMontagem(x: unknown): x is DadosDaMontagem {
  const d = x as DadosDaMontagem | null;
  return !!d && typeof d === "object" && Array.isArray(d.pecas) && d.pecas.length > 0 && d.pecas.length <= 16 && Array.isArray(d.ligacoes) && d.ligacoes.length <= 64
    && d.pecas.every((p) => p && typeof p.id === "string" && typeof p.nome === "string" && typeof p.tipo === "string" && Object.prototype.hasOwnProperty.call(TAGS, p.tipo))
    && d.ligacoes.every((l) => l && typeof l.de === "string" && typeof l.para === "string" && /^#[0-9a-f]{6}$/i.test(l.cor));
}
