/**
 * lib/agent/revisaoNoturna/rodar.ts — a REVISÃO NOTURNA DO ROTEAMENTO, lado servidor (banco + modelos + motor).
 * O método e o porquê estão em ./nucleo.ts. Aqui: buscar turnos, reconstruir a conversa, chamar o propositor, sondar
 * (o motor de verdade, offline, só leitura), o juiz cego nas duas ordens e a reflexão. Grava em RevisaoRoteamento.
 *
 * Seguro por construção: a sonda NÃO tem userId (memória da pessoa não é lida nem gravada), `persistMemory` é no-op,
 * ferramentas fora de FERRAMENTAS_DA_SONDA respondem "bloqueado", e intenções com efeito colateral não são sondadas.
 * O ledger grava o custo com agentKey "revisao-roteamento" (dá pra ver quanto a noite custou).
 */
import type { IntentId, StructuredAnswer } from "@/lib/agent/contracts";
import { INTENTS, isIntentId } from "@/lib/agent/contracts";
import {
  amostrar, lerEscolha, lerProposta, lerReflexao, podeSondar, promptJuiz, promptPropositor, promptReflexao, propostasDaNoite,
  resumir, usuarioJuiz, usuarioPropositor, usuarioReflexao, vereditoDasOrdens, FERRAMENTAS_DA_SONDA,
  type Caso, type Msg, type RotaGravada, type TurnoAmostravel,
} from "@/lib/agent/revisaoNoturna/nucleo";
import type { ReplayAoVivo } from "@/lib/agent/replayRoteamento/replay";

type Env = Record<string, string | undefined>;
const num = (v: string | undefined, padrao: number, max: number) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.min(n, max) : padrao; };
const LEDGER = { agentKey: "revisao-roteamento", surface: "admin" as const };

/** a flag: a rota só existe com REVISAO_ROTEAMENTO=1 */
export const revisaoLigada = (env: Env = process.env) => env.REVISAO_ROTEAMENTO === "1";

export type Ia = <T>(system: string, user: string, phase: string) => Promise<T>;
export type Sonda = (p: { mensagem: string; historico: Msg[]; intent: IntentId; surface: string }) => Promise<string>;

export type DepsRevisao = {
  prisma: any;
  ia?: Ia;
  sonda?: Sonda;
  env?: Env;
  agora?: () => Date;
  /** os casos confirmados (lib/agent/replayRoteamento) contra o classify real — padrão: kNN + modelo de prod */
  replay?: () => Promise<ReplayAoVivo>;
};

async function replayPadrao(): Promise<ReplayAoVivo> {
  const [{ conferirAoVivo }, { classify }, arquivo] = await Promise.all([
    import("@/lib/agent/replayRoteamento/replay"), import("@/lib/agent/router"), import("@/lib/agent/replayRoteamento/casos.json"),
  ]);
  return conferirAoVivo((arquivo.default ?? arquivo).casos as any, classify);
}

// ───────────────────────────── modelos ─────────────────────────────
function iaPadrao(env: Env): Ia {
  return async <T>(system: string, user: string, phase: string) => {
    const { gerarJsonRes } = await import("@/lib/llm/envelope");
    const { valor } = await gerarJsonRes<T>({
      system, user, json: true, temperature: 0, timeoutMs: 45_000, model: env.REVISAO_MODELO?.trim() || undefined,
      ctx: { ...LEDGER, phase: `revisao:${phase}` },
    });
    return valor;
  };
}

/** a resposta (HarnessOutput gravado ou StructuredAnswer da sonda) em texto, como a pessoa leu */
export async function textoDe(saida: unknown): Promise<string> {
  const o = (saida ?? {}) as { mode?: string; answer?: StructuredAnswer; text?: string; nucleo?: string };
  const { renderStructuredAnswer } = await import("@/lib/agent/aura-harness");
  if (o.mode === "structured" && o.answer) return renderStructuredAnswer(o.answer);
  if (typeof o.text === "string") return o.text;
  if (typeof o.nucleo === "string") return renderStructuredAnswer(o as StructuredAnswer);
  return "";
}

/** o MOTOR DE VERDADE com a intenção forçada — offline, sem pessoa, só leitura */
function sondaPadrao(): Sonda {
  return async ({ mensagem, historico, intent, surface }) => {
    const [{ buildHarnessDeps }, { runTrajectoryTraced }, runtime] = await Promise.all([
      import("@/lib/agent/aura-harness"), import("@/lib/agent/trajectory"), import("@/lib/agent/runtime"),
    ]);
    const hctx: any = { activeTab: surface || "sala-de-estudos", plan: "free", execMode: "auto", currentGoal: mensagem.slice(0, 200) };
    const runToolImpl: typeof runtime.runToolByName = async (name, args, c, o) =>
      FERRAMENTAS_DA_SONDA.has(name)
        ? runtime.runToolByName(name, args, c, o)
        : ({ ok: false, error: "ferramenta bloqueada na revisão (só leitura)", code: "bloqueada", provenance: {} } as any);
    const base = buildHarnessDeps(hctx, { history: historico, ledger: { ...LEDGER, phase: "revisao:sonda" } as any, runToolImpl, retryDelayMs: 0 });
    const academicMode = surface === "pesquisa" ? "enforced" : "flexible";
    const deps = {
      ...base,
      classify: async () => ({ intent, mode: INTENTS[intent].mode, academicMode } as any),
      persistMemory: async () => undefined,
      emit: () => undefined,
    };
    const prazo = new Promise<never>((_, rej) => setTimeout(() => rej(new Error("sonda passou de 120 s")), 120_000));
    const { answer } = await Promise.race([runTrajectoryTraced(mensagem, hctx, deps as any), prazo]);
    return textoDe(answer);
  };
}

// ───────────────────────────── banco ─────────────────────────────
async function turnosDasUltimas24h(prisma: any, agora: Date): Promise<(TurnoAmostravel & { surface: string; scopeId: string | null; answer: unknown })[]> {
  const desde = new Date(agora.getTime() - 24 * 3600_000);
  const linhas = await prisma.chatTurn.findMany({
    where: { createdAt: { gte: desde }, status: "done" },
    select: { id: true, userId: true, prompt: true, rota: true, status: true, createdAt: true, surface: true, scopeId: true, answer: true },
    orderBy: { createdAt: "desc" },
    take: 3000,
  });
  return linhas.map((l: any) => ({ ...l, rota: l.rota && isIntentId(l.rota.intent) ? (l.rota as RotaGravada) : null }));
}

/** a conversa antes do turno: os turnos anteriores da MESMA conversa (pessoa + sala + escopo), até 3 trocas */
async function historicoDe(prisma: any, t: { userId: string; surface: string; scopeId: string | null; createdAt: Date }): Promise<Msg[]> {
  if (!t.scopeId) return [];
  const antes = await prisma.chatTurn.findMany({
    where: { userId: t.userId, surface: t.surface, scopeId: t.scopeId, createdAt: { lt: t.createdAt }, status: "done" },
    select: { prompt: true, answer: true }, orderBy: { createdAt: "desc" }, take: 3,
  });
  const msgs: Msg[] = [];
  for (const a of antes.reverse()) {
    msgs.push({ role: "user", text: a.prompt });
    const r = await textoDe(a.answer);
    if (r) msgs.push({ role: "model", text: r });
  }
  return msgs;
}

// ───────────────────────────── a rodada ─────────────────────────────
/**
 * Roda uma revisão inteira e grava em RevisaoRoteamento(id). Nunca lança: erro de caso fica no caso; erro geral vira
 * status "erro". Grava o andamento a cada caso (uma rodada interrompida deixa a evidência que juntou).
 */
export async function rodarRevisao(id: string, d: DepsRevisao): Promise<void> {
  const env = d.env ?? process.env;
  const ia = d.ia ?? iaPadrao(env);
  const sonda = d.sonda ?? sondaPadrao();
  const agora = (d.agora ?? (() => new Date()))();
  const casos: Caso[] = [];
  const salvar = (extra: Record<string, unknown>) => d.prisma.revisaoRoteamento.update({ where: { id }, data: { casos: casos as any, ...extra } });
  // 1º os erros que já aconteceram: kNN e modelo mudam sem PR, então o replay ao vivo roda toda noite (falha não para a revisão)
  let replay: ReplayAoVivo | { erro: string } | undefined;
  try { replay = await (d.replay ?? replayPadrao)(); } catch (e) { replay = { erro: String((e as Error)?.message ?? e).slice(0, 300) }; }
  const comReplay = (r: object) => ({ ...r, replay });
  try {
    const { INTENCOES_DESCRITAS } = await import("@/lib/agent/router");
    const { EXEMPLOS } = await import("@/lib/agent/roteadorKnn");
    const existentes = Object.values(EXEMPLOS).flat();
    const turnos = await turnosDasUltimas24h(d.prisma, agora);
    const porId = new Map(turnos.map((t) => [t.id, t]));
    const amostra = amostrar(turnos, { n: num(env.REVISAO_N, 20, 60), semente: agora.toISOString().slice(0, 10) });
    let sondas = 0; const maxSondas = num(env.REVISAO_MAX_SONDAS, 6, 20);

    for (const a of amostra) {
      const t = porId.get(a.id)!;
      const rota = t.rota!;
      const caso: Caso = { turnoId: t.id, intentProd: rota.intent, via: rota.via, intentProposta: null, sondado: false };
      casos.push(caso);
      try {
        const historico = await historicoDe(d.prisma, t);
        const p = lerProposta(await ia(promptPropositor(INTENCOES_DESCRITAS), usuarioPropositor(historico, t.prompt, rota.intent), "propor"), rota.intent);
        caso.intentProposta = p.intent; caso.motivoProposta = p.motivo;
        if (!p.intent) continue;                                      // manter a base: resposta válida
        const barrado = podeSondar(rota.intent, p.intent) ?? (sondas >= maxSondas ? "teto de sondas da noite" : null);
        if (barrado) { caso.motivoNaoSondado = barrado; continue; }
        sondas++;
        // condições IGUAIS: as duas respostas saem da sonda (offline), não a de prod contra a da sonda
        const [rProd, rProposta] = await Promise.all([
          sonda({ mensagem: t.prompt, historico, intent: rota.intent, surface: t.surface }),
          sonda({ mensagem: t.prompt, historico, intent: p.intent, surface: t.surface }),
        ]);
        caso.sondado = true;
        const sys = promptJuiz();
        const [o1, o2] = await Promise.all([
          ia<unknown>(sys, usuarioJuiz(historico, t.prompt, rProd, rProposta), "juiz"),      // prod = A
          ia<unknown>(sys, usuarioJuiz(historico, t.prompt, rProposta, rProd), "juiz"),      // prod = B
        ]);
        const e1 = lerEscolha(o1), e2 = lerEscolha(o2);
        caso.escolhas = [e1 ?? "empate", e2 ?? "empate"];
        caso.veredito = vereditoDasOrdens(e1, e2);
        if (caso.veredito === "rota_errada") {
          caso.proposta = lerReflexao(
            await ia(promptReflexao(), usuarioReflexao(historico, t.prompt, rota.intent, p.intent), "refletir"),
            { intent: p.intent, intentAntes: rota.intent, turnoId: t.id, existentes: [...existentes, ...casos.flatMap((c) => (c.proposta ? [c.proposta.exemplo] : []))] },
          );
        }
      } catch (e) {
        caso.erro = String((e as Error)?.message ?? e).slice(0, 300);
      } finally {
        await salvar({}).catch(() => null);
      }
    }
    await salvar({ status: "pronta", resumo: comReplay(resumir(casos)) as any, propostas: propostasDaNoite(casos) as any });
  } catch (e) {
    await salvar({ status: "erro", erro: String((e as Error)?.message ?? e).slice(0, 1000), resumo: comReplay(resumir(casos)) as any }).catch(() => null);
  }
}

/** cria a rodada e dispara em SEGUNDO PLANO (a rota devolve o id na hora; o cron acompanha pelo GET) */
export async function iniciarRevisao(d: DepsRevisao): Promise<string> {
  const agora = (d.agora ?? (() => new Date()))();
  const r = await d.prisma.revisaoRoteamento.create({ data: { status: "rodando", semente: agora.toISOString().slice(0, 10) } });
  void rodarRevisao(r.id, d).catch((e) => console.warn("[revisao-roteamento] falhou:", String((e as Error)?.message ?? e).slice(0, 200)));
  return r.id;
}

/** uma rodada "rodando" há mais que isso morreu com o processo (deploy/restart) */
export const ABANDONO_MS = 90 * 60_000;

/** o que a rota devolve: status, resumo e propostas — NUNCA os casos (que têm o texto dos turnos) */
export async function estadoDaRevisao(prisma: any, id: string, agora: Date = new Date()) {
  const r = await prisma.revisaoRoteamento.findUnique({ where: { id }, select: { status: true, resumo: true, propostas: true, erro: true, createdAt: true, semente: true } });
  if (!r) return null;
  const abandonada = r.status === "rodando" && agora.getTime() - new Date(r.createdAt).getTime() > ABANDONO_MS;
  return { id, status: abandonada ? "abandonada" : r.status, semente: r.semente, resumo: r.resumo ?? null, propostas: r.propostas ?? [], erro: r.erro ?? null };
}
