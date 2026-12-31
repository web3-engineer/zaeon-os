/**
 * O que o agente já trouxe da rede há pouco, guardado no processo para não pedir de novo.
 *
 * Numa conversa o agente costuma abrir o mesmo link e repetir a mesma busca em turnos seguidos. Cada repetição era
 * um pedido novo ao site e à busca, com a mesma espera. Aqui o resultado BOM fica guardado por alguns minutos.
 *
 * Limites, de propósito:
 * - só resultado que deu certo é guardado: uma falha (site fora, busca vazia) é tentada de novo na vez seguinte;
 * - a leitura de um link é guardada POR PESSOA (o endereço pode levar algo que é só dela); a busca, que é pública, por consulta;
 * - teto de entradas e de letras; passando, sai a mais antiga. Uma entrada maior que o teto inteiro não entra;
 * - vive na memória do processo: some no reinício e não é dividida entre processos.
 */
export type Guardado<T> = { valor: T; haMs: number };
export type Deposito<T> = {
  pegar(chave: string): Guardado<T> | null;
  por(chave: string, valor: T, letras: number): boolean;
  limpar(): void;
  readonly entradas: number;
  readonly letras: number;
};

export function criarDeposito<T>(o: { validadeMs: number; maxEntradas: number; maxLetras: number; agora?: () => number }): Deposito<T> {
  const agora = o.agora ?? Date.now;
  const m = new Map<string, { valor: T; em: number; letras: number }>();
  let total = 0;
  const tirar = (k: string) => { const e = m.get(k); if (e) { total -= e.letras; m.delete(k); } };
  return {
    pegar(chave) {
      const e = m.get(chave);
      if (!e) return null;
      const ha = agora() - e.em;
      if (ha < 0 || ha >= o.validadeMs) { tirar(chave); return null; }
      return { valor: e.valor, haMs: ha };
    },
    por(chave, valor, letras) {
      const n = Math.max(0, Math.floor(letras) || 0);
      tirar(chave);
      if (n > o.maxLetras || o.maxEntradas < 1) return false;
      const t = agora();
      for (const [k, e] of m) if (t - e.em >= o.validadeMs || t < e.em) tirar(k);
      while (m.size >= o.maxEntradas || total + n > o.maxLetras) { const velha = m.keys().next(); if (velha.done) break; tirar(velha.value); }
      m.set(chave, { valor, em: t, letras: n }); total += n;
      return true;
    },
    limpar() { m.clear(); total = 0; },
    get entradas() { return m.size; },
    get letras() { return total; },
  };
}

/** a consulta como chave: sem diferença de maiúscula nem de espaço sobrando */
export const chaveDaConsulta = (q: string): string => String(q ?? "").normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();
/** o link como chave, por pessoa; sem pessoa não há chave (e nada é guardado). O trecho depois de # não muda a página. */
export function chaveDoLink(userId: string | undefined | null, url: string): string | null {
  const u = String(userId ?? "").trim();
  if (!u) return null;
  let limpo = String(url ?? "").trim();
  try { const p = new URL(limpo); p.hash = ""; limpo = p.toString(); } catch { return null; }
  return `${u}\n${limpo}`;
}

export const VALIDADE_LEITURA_MS = 10 * 60_000;
export const VALIDADE_BUSCA_MS = 5 * 60_000;
/** "há 3 min", para o agente (e a pessoa) saberem que aquilo não foi lido agora */
export const haQuanto = (ms: number): string => (ms < 60_000 ? "há menos de 1 minuto" : `há ${Math.floor(ms / 60_000)} min`);
