/**
 * O convite da Travessia (PURO): a página /travessia, aberta a qualquer pessoa, sem login. O jogo é uma pausa no
 * trabalho, e o objetivo é chegar ao buraco negro. Os textos do link compartilhado saem daqui.
 */
export const ROTA_TRAVESSIA = "/travessia";
export const TITULO_CONVITE = "Relaxa um pouco do trabalho e joga";
export const DESCRICAO_CONVITE = "Suba na moto e tente chegar ao buraco negro. Grátis, no navegador e sem login.";

/** 128400 → "2:08" */
export function tempoLegivel(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** o que vai junto do link; com `ms`, quem manda já chegou lá e desafia o outro */
export const textoDoConvite = (ms?: number | null): string =>
  ms ? `Cheguei ao buraco negro em ${tempoLegivel(ms)}. Faz uma pausa e tenta bater meu tempo.` : "Relaxa um pouco do trabalho e joga essa comigo: o objetivo é chegar ao buraco negro.";
