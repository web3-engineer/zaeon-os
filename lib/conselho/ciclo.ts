/**
 * lib/conselho/ciclo.ts — os ciclos 2+ da árvore ("Temporadas"; C9).
 *   - O nível 7 decidido com o estudo concluído abre o ciclo seguinte no nível 4, com o que o lançamento decidiu na pauta.
 *   - Do ciclo 2 em diante os gatilhos AUTOMÁTICOS da Sala não valem mais: eles já estão todos alcançados (o estudo
 *     terminou) e reabririam ciclo atrás de ciclo sozinhos. Quem abre o próximo nível é o dono do estudo.
 * PURO, menos `avancarPeloDono`, que recebe o `avancarArvore` do orquestrador (sem import circular).
 */
import { ROTULO_NIVEL, NIVEIS } from "./referencias";
import { opcoesDe, registroDe, type NoRow } from "./server";
import type { GatilhoArvore } from "./arvore";

/** os gatilhos da Sala (lição feita, tarefa provada, estudo concluído) só dirigem o 1º ciclo */
export const gatilhosAutomaticos = (ciclo: number): boolean => ciclo <= 1;

/** "o que o mundo respondeu": o registro do nível 7 do ciclo anterior, em texto para a pauta do nível 4 */
export function heranca(nos: NoRow[], ciclo: number): string | null {
  if (ciclo <= 1) return null;
  const n = nos.find((x) => x.ciclo === ciclo - 1 && x.nivel === 7 && x.estado === "decidido");
  const r = n && registroDe(n);
  if (!n || !r) return null;
  const escolhida = opcoesDe(n).find((o) => o.id === r.escolhida);
  return [
    `Temporada ${ciclo}. O ciclo anterior terminou no nível 7 (${ROTULO_NIVEL[NIVEIS[6]]})`,
    escolhida ? `com a decisão "${escolhida.titulo}"` : "",
    `— ${r.motivo} Consenso: ${r.consenso}`,
    r.hipoteses.length ? `Hipóteses que ficaram por conferir: ${r.hipoteses.slice(0, 4).join("; ")}.` : "",
    "Decida agora o que muda com o que se aprendeu desde o lançamento.",
  ].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
}

/** O livro que entra na pauta: o de sempre e, ao abrir um ciclo novo (nível 4), a herança do ciclo anterior na frente. */
export function livroDoCiclo(base: string[], nos: NoRow[], ciclo: number, nivel: number): string[] {
  const h = nivel === 4 ? heranca(nos, ciclo) : null;
  return h ? [h, ...base] : base;
}

type Avancar = (estudoId: string, gatilho: GatilhoArvore) => Promise<{ ciclo: number; niveis: number[] }>;
/**
 * O dono pede o próximo passo do conselho: o próximo nível livre do ciclo; com o 7 decidido e o estudo concluído,
 * o ciclo seguinte. Nunca pula nível nem reabre decidido (quem garante é `niveisParaAbrir`).
 */
export async function avancarPeloDono(avancar: Avancar, estudoId: string, o: { concluido: boolean }): Promise<{ ciclo: number; niveis: number[] }> {
  const r = await avancar(estudoId, "manual");
  if (r.niveis.length || !o.concluido) return r;
  return avancar(estudoId, "concluido");
}
