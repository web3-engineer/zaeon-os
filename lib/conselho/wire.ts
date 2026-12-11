/**
 * lib/conselho/wire.ts — os eventos ao vivo do Conselho (K5), no canal de presença do estudo (PURO).
 * O payload do Pusher tem limite de 10 KB: texto longo vai truncado e o cliente busca o resto em
 * GET /api/estudo/[id]/conselho/no/[noId].
 */
import type { EstadoAgente } from "@/lib/canal/estadoAgente";
import { rotulo } from "@/lib/canal/estadoAgente";
import type { Fala } from "@/lib/reuniao/tipos";
import type { ValorVoto } from "@/lib/reuniao/voto";

export const EV_CONSELHO_ESTADO = "conselho:estado";
export const EV_CONSELHO_FALA = "conselho:fala";
export const EV_CONSELHO_VOTO = "conselho:voto";
export const EV_CONSELHO_NO = "conselho:no";
export const EV_CONSELHO_RECADO = "conselho:recado";

export const FALA_MAX = 1200;
export const RETICENCIAS = "…";

export type WireEstado = { agentKey: string; estado: EstadoAgente; noId?: string; frase: string };
export type WireFala = { noId: string; nivel: number; quem: string; papel: string; rodada: number; texto: string; cortada?: true };
export type WireVoto = { noId: string; agentKey: string; valor: ValorVoto };
export type WireNo = { noId: string; nivel: number; ciclo: number; estado: string; escolhida?: string };
export type WireRecado = { paraUserId: string; agentKey: string };

export const cortar = (texto: string, max = FALA_MAX): { texto: string; cortada: boolean } =>
  texto.length <= max ? { texto, cortada: false } : { texto: texto.slice(0, max - 1) + RETICENCIAS, cortada: true };

export const wireEstado = (agentKey: string, nome: string, estado: EstadoAgente, noId?: string): WireEstado =>
  ({ agentKey, estado, ...(noId ? { noId } : {}), frase: estado === "ocioso" ? "" : rotulo(nome, estado) });

export function wireFala(noId: string, nivel: number, f: Fala): WireFala {
  const c = cortar(f.texto);
  return { noId, nivel, quem: f.quem, papel: f.papel, rodada: f.rodada, texto: c.texto, ...(c.cortada ? { cortada: true as const } : {}) };
}

/** A justificativa do voto NÃO vai no fio: só no GET do nó. */
export const wireVoto = (noId: string, agentKey: string, valor: ValorVoto): WireVoto => ({ noId, agentKey, valor });

export const wireNo = (n: { id: string; nivel: number; ciclo: number; estado: string }, escolhida?: string | null): WireNo =>
  ({ noId: n.id, nivel: n.nivel, ciclo: n.ciclo, estado: n.estado, ...(escolhida ? { escolhida } : {}) });

/** A6: o canal é de TODOS da sala — o recado vai sem o texto; o navegador de quem recebe busca o dele pelo GET. */
export const wireRecado = (paraUserId: string, agentKey: string): WireRecado => ({ paraUserId, agentKey });
