/**
 * lib/agent/replayRoteamento/replay.ts — os erros de roteamento que já aconteceram não voltam. PURO.
 *
 * casos.json guarda cada erro confirmado (ou o contorno dele). Duas camadas conferem os MESMOS casos:
 *  - SEM REDE (CI, a cada PR — replay.test.ts): a colagem da continuação, as regras fixas do roteador, o fallback
 *    offline e o portão do gráfico "Papers por ano". O que não depende de embedding nem de modelo.
 *  - AO VIVO (revisão noturna, lib/agent/revisaoNoturna/rodar.ts): o classify de verdade (kNN + modelo) em cada caso.
 *    Falha aqui não quebra build — aparece no resumo da Action, porque kNN e modelo mudam sem PR.
 *
 * A revisão noturna acrescenta casos pelo mesmo PR que acrescenta exemplos ao kNN (scripts/revisao-roteamento).
 */
import { INTENTS, type IntentId } from "@/lib/agent/contracts";
import { classifyHeuristic, regraDeterministica, type CtxRoteador, type RouterResult } from "@/lib/agent/router";
import { textoParaRotear } from "@/lib/agent/continuacao";
import { cabePapersPorAno } from "@/lib/agent/graficosDoTurno";

export type Caso = {
  id: string;
  mensagem: string;
  /** a pergunta anterior do usuário, quando a mensagem é continuação */
  anterior?: string;
  esperado: IntentId;
  /** outras intenções que também servem (caso ambíguo) */
  tambemAceita?: IntentId[];
  /** nenhuma camada pode dar estas */
  naoPode?: IntentId[];
  /** o fallback sem rede também tem que acertar */
  heuristica?: boolean;
  /** se o "Papers por ano" pode sair */
  grafico?: boolean;
  origem?: string;
};

export const ehIntent = (x: unknown): x is IntentId => typeof x === "string" && Object.hasOwn(INTENTS, x);

/** Problemas de FORMATO do arquivo (id repetido, intenção que não existe, esperado proibido). Vazio = ok. */
export function validarCasos(casos: readonly unknown[]): string[] {
  const erros: string[] = [];
  const ids = new Set<string>();
  casos.forEach((bruto, i) => {
    const c = bruto as Partial<Caso>;
    const nome = typeof c?.id === "string" && c.id ? c.id : `#${i}`;
    if (typeof c?.id !== "string" || !c.id) erros.push(`${nome}: sem id`);
    else if (ids.has(c.id)) erros.push(`${nome}: id repetido`);
    else ids.add(c.id);
    if (typeof c?.mensagem !== "string" || !c.mensagem.trim()) erros.push(`${nome}: sem mensagem`);
    if (!ehIntent(c?.esperado)) erros.push(`${nome}: esperado "${String(c?.esperado)}" não é intenção`);
    for (const campo of ["tambemAceita", "naoPode"] as const) {
      const v = c?.[campo];
      if (v === undefined) continue;
      if (!Array.isArray(v)) erros.push(`${nome}: ${campo} tem que ser lista`);
      else for (const x of v) if (!ehIntent(x)) erros.push(`${nome}: ${campo} tem "${String(x)}", que não é intenção`);
    }
    if (c?.naoPode?.includes(c.esperado as IntentId)) erros.push(`${nome}: esperado está em naoPode`);
    if (c?.tambemAceita?.some((x) => c.naoPode?.includes(x))) erros.push(`${nome}: tambemAceita e naoPode se cruzam`);
  });
  return erros;
}

/** O texto que o roteador vê (a continuação colada na pergunta anterior, como em produção). */
export function textoDoCaso(c: Caso): string {
  return textoParaRotear(c.mensagem, c.anterior ? [{ role: "user", text: c.anterior }] : []);
}

const aceita = (c: Caso, intent: IntentId) => intent === c.esperado || !!c.tambemAceita?.includes(intent);

/** Camada SEM REDE. Devolve os problemas (vazio = o caso passa). */
export function conferirSemRede(c: Caso, ctx: CtxRoteador = {}): string[] {
  const texto = textoDoCaso(c);
  const problemas: string[] = [];

  const regra = regraDeterministica(texto, ctx);
  if (regra && !aceita(c, regra)) problemas.push(`regra fixa deu ${regra}, esperado ${c.esperado}`);

  const heu = classifyHeuristic(texto, ctx).intent;
  if (c.naoPode?.includes(heu)) problemas.push(`fallback offline deu ${heu}, que está em naoPode`);
  if (c.heuristica && !aceita(c, heu)) problemas.push(`fallback offline deu ${heu}, esperado ${c.esperado}`);

  if (c.grafico !== undefined) {
    const sai = cabePapersPorAno(c.esperado, c.mensagem);
    if (sai !== c.grafico) problemas.push(c.grafico ? `"Papers por ano" não sai e devia` : `"Papers por ano" sai e não devia`);
  }
  return problemas;
}

export type FalhaAoVivo = { id: string; esperado: IntentId; obtido: IntentId | null; via?: string; erro?: string };
export type ReplayAoVivo = { total: number; passaram: number; falhas: FalhaAoVivo[] };

/**
 * Camada AO VIVO: o classify real em cada caso, em série (o roteador é caminho quente da produção — não dispara 16
 * embeddings de uma vez). O resultado leva só ids e intenções: nunca a frase, que vai pro log da Action.
 */
export async function conferirAoVivo(
  casos: readonly Caso[],
  classify: (texto: string, ctx: CtxRoteador) => Promise<Pick<RouterResult, "intent" | "via">>,
  ctx: CtxRoteador = {},
): Promise<ReplayAoVivo> {
  const falhas: FalhaAoVivo[] = [];
  for (const c of casos) {
    try {
      const r = await classify(textoDoCaso(c), ctx);
      if (!aceita(c, r.intent)) falhas.push({ id: c.id, esperado: c.esperado, obtido: r.intent, via: r.via });
    } catch (e) {
      falhas.push({ id: c.id, esperado: c.esperado, obtido: null, erro: e instanceof Error ? e.message.slice(0, 120) : "erro" });
    }
  }
  return { total: casos.length, passaram: casos.length - falhas.length, falhas };
}
