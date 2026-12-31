/**
 * PREVER ANTES DE MEXER (PURO): monta, a partir da própria simulação, uma pergunta de previsão ("se a velocidade for de
 * 2 para 6, o espaço em t = 5 s sobe, desce ou fica igual?") e já sabe a resposta, pela conta local das curvas.
 * Não chama modelo: a pergunta é sempre do mesmo molde, um controle por vez, no ponto onde a pessoa está na curva.
 */
import type { Parametro, SimulacaoSpec, Valores } from "./simulacao";

export type Palpite = "sobe" | "desce" | "igual";
export type Previsao = { parametro: Parametro; de: number; para: number; curva: number; x: number; antes: number; depois: number; resposta: Palpite };
export const PALPITES: readonly Palpite[] = ["sobe", "desce", "igual"];
export const NOME_DO_PALPITE: Record<Palpite, string> = { sobe: "Sobe", desce: "Desce", igual: "Fica igual" };

/** A k-ésima previsão: roda pelos controles; a cada volta completa, inverte o sentido da mudança. Sem curva com valor no ponto, null. */
export function montarPrevisao(spec: SimulacaoSpec, v: Valores, x: number, k: number): Previsao | null {
  const n = spec.parametros.length; if (!n) return null;
  for (let salto = 0; salto < n; salto++) {
    const p = spec.parametros[(k + salto) % n], de = v[p.nome], faixa = p.max - p.min; if (!(faixa > 0) || !Number.isFinite(de)) continue;
    const passo = faixa / 100, sobeBase = de - p.min < p.max - de, vira = Math.floor(k / n) % 2 === 1;
    const alvo = (sobe: boolean) => { const t = Math.max(p.min, Math.min(p.max, de + (sobe ? 0.4 : -0.4) * faixa)); return Number((p.min + Math.round((t - p.min) / passo) * passo).toPrecision(12)); };
    let para = alvo(sobeBase !== vira); if (Math.abs(para - de) < passo) para = alvo(sobeBase === vira); if (Math.abs(para - de) < passo) continue;
    for (let c = 0; c < spec.curvas.length; c++) {
      const antes = spec.curvas[c].f(x, v), depois = spec.curvas[c].f(x, { ...v, [p.nome]: para }); if (!Number.isFinite(antes) || !Number.isFinite(depois)) continue;
      const folga = 1e-6 * Math.abs(spec.y.faixa[1] - spec.y.faixa[0]), d = depois - antes;
      return { parametro: p, de, para, curva: c, x, antes, depois, resposta: Math.abs(d) <= folga ? "igual" : d > 0 ? "sobe" : "desce" };
    }
  }
  return null;
}
