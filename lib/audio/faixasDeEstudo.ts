/**
 * lib/audio/faixasDeEstudo — as músicas da Sala de Estudos: leves, sem voz, de fundo. A pessoa escolhe; fica neste aparelho.
 * Foram compostas para a sala (scripts/som/musica_de_estudo.py), sem trecho de ninguém.
 */
export const FAIXAS = [
  { id: "piano", nome: "Piano calmo", src: "/assets/sounds/estudo-piano.mp3" },
  { id: "lofi", nome: "Lo-fi leve", src: "/assets/sounds/estudo-lofi.mp3" },
  { id: "ambiente", nome: "Ambiente", src: "/assets/sounds/estudo-ambiente.mp3" },
  { id: "chuva", nome: "Chuva", src: "/assets/sounds/estudo-chuva.mp3" },
] as const;
export type FaixaId = (typeof FAIXAS)[number]["id"];
export const CHAVE_FAIXA = "zaeon:estudo:faixa";

export const faixaDe = (id: string | null | undefined) => FAIXAS.find((f) => f.id === id) ?? FAIXAS[0];
export function lerFaixa(): FaixaId { try { return faixaDe(localStorage.getItem(CHAVE_FAIXA)).id; } catch { return FAIXAS[0].id; } }
export function guardarFaixa(id: FaixaId): void { try { localStorage.setItem(CHAVE_FAIXA, id); } catch { /* sem armazenamento */ } }
