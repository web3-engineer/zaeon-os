/**
 * Cyberespaço — a NAVE DO COWORKING feita em Unity (PURO), no fundo do mar: é nela que se começa em /lounge-cosmico
 * (dez/2026, pedido do dono). Mora em public/nave e roda num iframe da mesma origem (components/cyber/NaveUnity), com o
 * mesmo jeito de conversar da Travessia (lib/cyber/travessia), só que com o tipo `zaeon:nave`.
 *
 * As outras pessoas, a conversa, os estudos e a voz entram com a fatia "bordo" (lib/cyber/coworking/flags). Desligada, isso segue na
 * nave em three.js (`?nave=atual`), e o convite (`?sala=`) também abre lá. O mundo de todos (`?mundo=1`) é sempre de lá.
 */
import { LOUNGE_ROTA } from "@/lib/ui/loungeHub";
import { fatiaLigada } from "@/lib/cyber/coworking/flags";

export const ENDERECO_NAVE = "/nave/index.html";
export const TIPO_NAVE = "zaeon:nave";
export const ENCERRAR_NAVE = "zaeon:nave:encerrar";
/** a nave em three.js, com as pessoas, a conversa e os estudos */
export const ROTA_NAVE_ATUAL = `${LOUNGE_ROTA}?nave=atual`;
/** onde se chega depois da Travessia: o mundo de todos */
export const ROTA_CHEGADA = `${LOUNGE_ROTA}?mundo=1&chegada=travessia`;

/** este endereço abre a nave nova? (o mundo e `?nave=atual` são da nave em three.js; o convite também, sem a fatia "bordo") */
export function abreNaveUnity(search: string, comConvite = fatiaLigada("bordo")): boolean {
  const q = new URLSearchParams(search);
  return q.get("mundo") !== "1" && (comConvite || !q.get("sala")) && q.get("nave") !== "atual";
}

export type EventoNave = "pronto" | "erro" | "portal" | "estudos";
const EVENTOS: readonly string[] = ["pronto", "erro", "portal", "estudos"];

/** lê o que chegou pelo postMessage; `null` = não é da nave (ou não presta) */
export function lerEventoNave(data: unknown): EventoNave | null {
  if (typeof data !== "object" || data === null || (data as { type?: unknown }).type !== TIPO_NAVE) return null;
  const e = (data as { dados?: { evento?: unknown } | null }).dados?.evento;
  return typeof e === "string" && EVENTOS.includes(e) ? (e as EventoNave) : null;
}

/** o endereço da nave: `site=1` liga as mensagens dela; a cor da MOTO e a do TRAJE são de quem joga (sem traje = o preto, do fundador); cor estranha fica de fora */
export function urlDaNave(o: { moto?: string | null; traje?: string | null } = {}): string {
  const hex = (c?: string | null) => /^#?([0-9a-f]{6})$/i.exec(c ?? "")?.[1]?.toLowerCase();
  const q = [["site", "1"], ["cor", hex(o.moto)], ["traje", hex(o.traje)]].filter(([, v]) => v).map(([k, v]) => `${k}=${v}`).join("&");
  return `${ENDERECO_NAVE}?${q}`;
}
