/**
 * Cyberespaço — a TRAVESSIA (PURO): a fase de moto feita em Unity (dez/2026, o dono: "deixar tudo que já é leve e
 * acrescentar no Unity"). Mora em public/travessia (uns 8 MB, já comprimidos) e SÓ baixa quando alguém sai da nave de moto rumo a um buraco negro: o
 * components/cyber/TravessiaUnity põe a página dela num iframe da mesma origem, por cima da cena pausada.
 *
 * A conversa é por postMessage: o jogo manda `{ type: "zaeon:travessia", dados: { evento, … } }`; a página manda
 * ENCERRAR antes de tirar o iframe. O projeto Unity fica fora deste repositório (só a build entra aqui).
 */
export const ENDERECO_TRAVESSIA = "/travessia/index.html";
export const TIPO_TRAVESSIA = "zaeon:travessia";
export const ENCERRAR_TRAVESSIA = "zaeon:travessia:encerrar";

/** como a travessia terminou: chegou (ou pulou), voltou pra nave, ou não abriu neste aparelho */
export type FimDaTravessia = "seguir" | "nave" | "erro";
/** só sai pro jogo quem deixa a NAVE de moto; quem não conseguiu abrir uma vez continua no caminho antigo */
export const abreTravessia = (o: { nivel: string | null | undefined; deMoto: boolean; falhou: boolean }) => o.nivel === "espaco" && o.deMoto && !o.falhou;

/** o endereço do jogo, já começando em voo (`direto=1`): a cor da MOTO e a do TRAJE de quem joga (sem traje = o preto, do fundador); cor estranha fica de fora */
export function urlDaTravessia(o: { moto?: string | null; traje?: string | null } = {}): string {
  const hex = (c?: string | null) => /^#?([0-9a-f]{6})$/i.exec(c ?? "")?.[1]?.toLowerCase();
  const q = [["direto", "1"], ["cor", hex(o.moto)], ["traje", hex(o.traje)]].filter(([, v]) => v).map(([k, v]) => `${k}=${v}`).join("&");
  return `${ENDERECO_TRAVESSIA}?${q}`;
}

export type EventoTravessia =
  | { evento: "pronto" | "erro" }
  | { evento: "sair"; seguir: boolean }
  | { evento: "fim"; venceu: boolean; pontos: number; recorde: number; ms: number; setor: number };

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : null);

/** lê o que chegou pelo postMessage; `null` = não é (ou não presta) */
export function lerEventoTravessia(data: unknown): EventoTravessia | null {
  if (typeof data !== "object" || data === null || (data as { type?: unknown }).type !== TIPO_TRAVESSIA) return null;
  const d = (data as { dados?: unknown }).dados;
  if (typeof d !== "object" || d === null) return null;
  const o = d as Record<string, unknown>;
  if (o.evento === "pronto" || o.evento === "erro") return { evento: o.evento };
  if (o.evento === "sair") return { evento: "sair", seguir: o.seguir === true };
  if (o.evento !== "fim") return null;
  const pontos = num(o.pontos), recorde = num(o.recorde), ms = num(o.ms), setor = num(o.setor);
  return pontos === null || recorde === null || ms === null || setor === null ? null : { evento: "fim", venceu: o.venceu === true, pontos, recorde, ms, setor };
}
