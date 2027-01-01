/**
 * VÍDEO DO DOCUMENTO — o PONTEIRO e o HOLOFOTE (PURO). O destaque já acendia o tópico da vez; aqui entram as contas do
 * ponto de luz que viaja até ele (o "laser" de quem apresenta), do holofote (o que já foi dito recua um pouco para o
 * tópico da vez sobressair) e de onde, no tempo, um tópico é falado (clicar no tópico leva a narração até lá).
 */
import { frasesEmOrdem, type Roteiro } from "./roteiro";

export type Caixa = { left: number; top: number; width: number; height: number };
export const MARGEM_PONTEIRO = 10, OPACIDADE_OCULTO = 0.18, OPACIDADE_RECUADO = 0.5;

/** o segundo em que o alvo (id de tópico ou "titulo") começa a ser falado NAQUELE slide; null = ninguém fala dele */
export function inicioDoAlvo(r: Roteiro, tempos: readonly number[], slide: number, alvo: string): number | null {
  const k = frasesEmOrdem(r).findIndex((f) => f.slide === slide && f.alvo === alvo);
  const t = k < 0 ? undefined : tempos[k];
  return typeof t === "number" && Number.isFinite(t) ? t : null;
}
/** onde o ponto de luz fica, em px a partir do canto do palco: à esquerda do alvo, no meio da altura dele, sem sair do palco */
export function pontoDoPonteiro(alvo: Caixa, palco: Caixa): { x: number; y: number } {
  const dentro = (v: number, max: number) => Math.max(MARGEM_PONTEIRO, Math.min(Math.max(MARGEM_PONTEIRO, max - MARGEM_PONTEIRO), v));
  return { x: Math.round(dentro(alvo.left - palco.left - MARGEM_PONTEIRO, palco.width)), y: Math.round(dentro(alvo.top - palco.top + alvo.height / 2, palco.height)) };
}
/** quanto um tópico aparece: ainda não dito quase some; o da vez inteiro; o já dito recua só com o holofote ligado */
export const opacidadeDoTopico = (e: { aceso: boolean; visto: boolean; holofote: boolean }): number => (!e.visto ? OPACIDADE_OCULTO : e.aceso || !e.holofote ? 1 : OPACIDADE_RECUADO);

export const MAX_TRECHO_DA_PERGUNTA = 160;
/** um trecho do slide para citar numa pergunta: uma linha só, sem aspas que fechem a citação, cortado no teto */
const citar = (t: unknown): string => { const x = String(t ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/["“”«»]/g, "'").replace(/\s+/g, " ").trim(); return x.length > MAX_TRECHO_DA_PERGUNTA ? `${x.slice(0, MAX_TRECHO_DA_PERGUNTA - 1).trimEnd()}…` : x; };
/**
 * O começo de uma pergunta sobre o que está na tela do vídeo: o slide e, se houver, o tópico da vez. A pessoa completa
 * e manda. Termina com espaço, pronto para ela continuar. Sem tópico (ou com um alvo que o slide não tem), fala do slide.
 */
export function perguntaSobreOPonto(o: { video?: string; slide: { titulo: string; topicos: readonly { id: string; texto: string }[] }; alvo: string | null | undefined }): string {
  const video = citar(o.video), slide = citar(o.slide.titulo), topico = citar(o.slide.topicos.find((t) => t.id === o.alvo)?.texto);
  const onde = [video ? `No vídeo “${video}”` : "No vídeo", slide ? `no slide “${slide}”` : ""].filter(Boolean).join(", ");
  return `${onde}${topico ? `, sobre o ponto “${topico}”` : ""}: `;
}
