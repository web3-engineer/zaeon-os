/**
 * Vigia de estagnação da coleta: o turno que gira sem trazer nada novo para.
 *
 * O laço de ferramentas já tem teto de voltas e não repete chamada idêntica (lib/agent/acao). Faltava o caso do meio:
 * o modelo pede coisas DIFERENTES a cada volta e nenhuma acrescenta evidência nova (a mesma página de novo por outro
 * caminho, buscas que voltam vazias). Cada volta dessas custa uma chamada de modelo e alguns segundos, e a resposta
 * sai igual. Aqui, depois de `limite` voltas seguidas sem novidade, a coleta se encerra.
 *
 * Uma volta vazia sozinha NÃO encerra: a segunda tentativa é justamente quem salva a primeira que falhou.
 */
export type Achado = { claim?: string; source?: { url?: string; title?: string } };

/** a identidade de um achado: o endereço da fonte quando há (sem o trecho depois de #), senão o começo do texto */
export function chaveDoAchado(a: Achado): string {
  const url = String(a.source?.url ?? "").trim();
  if (url) return `u:${url.replace(/#.*$/, "").replace(/\/+$/, "").toLowerCase()}`;
  return `t:${String(a.claim ?? "").normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim().slice(0, 200)}`;
}

export const VOLTAS_SEM_NOVIDADE = 2;

export function criarVigiaDeEstagnacao(limite = VOLTAS_SEM_NOVIDADE) {
  const vistos = new Set<string>();
  let seguidas = 0;
  return {
    /** marca como já visto o que estava reunido antes da coleta, sem contar como volta */
    semear(achados: readonly Achado[]): void { for (const a of achados) { const k = chaveDoAchado(a); if (k !== "t:") vistos.add(k); } },
    /** registra o que a volta trouxe; devolve quantos achados eram novos */
    registrar(achados: readonly Achado[]): number {
      let novos = 0;
      for (const a of achados) { const k = chaveDoAchado(a); if (k === "t:" || vistos.has(k)) continue; vistos.add(k); novos++; }
      seguidas = novos ? 0 : seguidas + 1;
      return novos;
    },
    /** verdadeiro quando as últimas `limite` voltas não trouxeram nada novo */
    get estagnou(): boolean { return limite > 0 && seguidas >= limite; },
    get seguidasSemNovidade(): number { return seguidas; },
  };
}
