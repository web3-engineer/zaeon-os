/**
 * A RESERVA DA BUSCA NA WEB (lib/search/web): quando a busca geral não está configurada ou caiu, a pergunta ainda tem
 * onde procurar sem chave nenhuma: a Wikipédia (lib/search/enciclopedia, host fixo), em português e, sem achado, em
 * inglês. Não substitui a busca geral (uma enciclopédia não tem notícia nem página de produto), e por isso cada achado
 * diz de onde veio e que a busca geral estava fora do ar. Nunca lança.
 */
import type { TextoAchado } from "@/lib/search/enciclopedia";

export const AVISO_DA_RESERVA = "[a busca geral na web estava fora do ar; isto veio só da Wikipédia, que não cobre notícia recente nem página de produto]";
export const MAX_TRECHO_DA_RESERVA = 900;
export type AchadoDaReserva = { claim: string; source: { title: string; url: string } };

/**
 * Ligada por padrão. `WEB_RESERVA=0` desliga (chave de emergência). Dentro dos testes automáticos ela fica desligada
 * para nenhum teste ir à internet sem querer; o teste que a exercita liga com `WEB_RESERVA=1` e simula a enciclopédia.
 */
export const reservaLigada = (env: Record<string, string | undefined> = process.env): boolean => env.WEB_RESERVA !== "0" && (!env.VITEST || env.WEB_RESERVA === "1");

/** só estes erros acionam a reserva: busca sem resultado é resposta, não queda */
export const buscaCaiu = (code: string): boolean => code === "web_unavailable" || code === "web_error";

/** PURO: os textos da enciclopédia no formato dos achados da busca, com o aviso no primeiro */
export function achadosDaReserva(textos: readonly TextoAchado[]): AchadoDaReserva[] {
  return textos.filter((t) => t?.titulo && t?.url && String(t.texto ?? "").trim()).map((t, i) => {
    const trecho = String(t.texto).replace(/\s+/g, " ").trim().slice(0, MAX_TRECHO_DA_RESERVA);
    return { claim: `${i === 0 ? `${AVISO_DA_RESERVA}\n` : ""}${t.titulo} (Wikipédia): ${trecho}`, source: { title: `${t.titulo} (Wikipédia)`, url: t.url } };
  });
}

type Buscar = (consulta: string, o: { idioma: "pt" | "en"; paginas: number; timeoutMs: number }) => Promise<TextoAchado[]>;
/** procura em português e, sem nada, em inglês; qualquer falha vira lista vazia */
export async function buscarNaReserva(consulta: string, buscar: Buscar): Promise<AchadoDaReserva[]> {
  for (const idioma of ["pt", "en"] as const) {
    const textos = await buscar(consulta, { idioma, paginas: 3, timeoutMs: 6_000 }).catch(() => [] as TextoAchado[]);
    const achados = achadosDaReserva(textos);
    if (achados.length) return achados;
  }
  return [];
}
