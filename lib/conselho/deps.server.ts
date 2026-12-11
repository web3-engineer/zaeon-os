/**
 * lib/conselho/deps.server.ts — as dependências REAIS do orquestrador (Prisma, modelo, Pusher, busca, fila).
 * Só é importado pelo worker/rota; os testes injetam fakes.
 */
import type { GerarReq } from "@/lib/llm/envelope";
import type { Mensagem } from "@/lib/reuniao/tipos";
import { CRITICO } from "@/lib/reuniao/critico";
import type { DepsOrq, ModeloConselho } from "./orquestrador";
import { prismaConselho } from "./server";
import { memoriaDoConselho } from "./memoria";
import type { EstudoDb } from "@/lib/estudo/server";
import type { AcompanharDb, DepsCiclo } from "./acompanhar/ciclo";

/** O system de quem veste o papel: persona da casa, ou o contexto do mentor do curso. */
export async function personas(): Promise<{ persona(agentKey: string): string; nomeDe(agentKey: string): string }> {
  const [{ PERSONAS, buildPersona }, { mentorBySlug, mentorSystemContext }, { rosterBase }] = await Promise.all([
    import("@/lib/ai/personas"), import("@/lib/agent/mentors"), import("@/lib/agents/roster"),
  ]);
  const nomes = new Map(rosterBase().map((a) => [a.agentKey, a.nome]));
  return {
    persona: (k) => {
      if (k === CRITICO.agentKey) return CRITICO.system;
      if (PERSONAS[k]) return buildPersona(k);
      const m = mentorBySlug(k);
      return m ? mentorSystemContext(m) : buildPersona(k);
    },
    nomeDe: (k) => (k === CRITICO.agentKey ? CRITICO.nome : nomes.get(k) ?? k),
  };
}

const emTexto = (ms: Mensagem[]): string => ms.map((m) => (m.role === "model" ? `[Você, antes]: ${m.text}` : m.text)).join("\n\n");

/** Membros no modelo barato (Flash, pelo envelope); PI e registro na cadeia forte do gerador. */
export function modeloReal(): ModeloConselho {
  const ctx = (a: { agentKey: string; userId: string; fase: string }) => ({ agentKey: a.agentKey, surface: "estudos", userId: a.userId, phase: a.fase }) as GerarReq["ctx"];
  return {
    async texto(a) {
      const system = a.agentKey === CRITICO.agentKey && !a.system ? CRITICO.system : a.system;
      if (a.tier === "forte") {
        const { gerarForteTexto } = await import("@/lib/estudo/gerador/modelo");
        return gerarForteTexto(system, emTexto(a.mensagens), { timeoutMs: 120_000, userId: a.userId, fase: a.fase, temperature: 0.2, maxOutputTokens: 2_500 });
      }
      const [{ gerar }, { GEMINI_MODEL_FLASH }] = await Promise.all([import("@/lib/llm/envelope"), import("@/lib/ai/model")]);
      return (await gerar({ system, messages: a.mensagens, model: GEMINI_MODEL_FLASH, temperature: 0.2, timeoutMs: 60_000, maxOutputTokens: 1_200, ctx: ctx(a) })).texto;
    },
    async json(a) {
      if (a.tier === "forte") {
        const { gerarForte } = await import("@/lib/estudo/gerador/modelo");
        return gerarForte<unknown>(a.system, a.user, { timeoutMs: 120_000, userId: a.userId, fase: a.fase, temperature: 0.2, maxOutputTokens: 3_000 });
      }
      const [{ gerarJson }, { GEMINI_MODEL_FLASH }] = await Promise.all([import("@/lib/llm/envelope"), import("@/lib/ai/model")]);
      return gerarJson<unknown>({ system: a.system, user: a.user, json: true, model: GEMINI_MODEL_FLASH, temperature: 0.2, timeoutMs: 45_000, maxOutputTokens: 1_500, ctx: ctx(a) });
    },
  };
}

let _deps: Promise<DepsOrq> | null = null;
export function depsReais(): Promise<DepsOrq> {
  _deps ??= (async (): Promise<DepsOrq> => {
    const [db, p, { triggerSafe }, { canalDoEstudo }, { retrievePapers }, { enfileirarConselho }] = await Promise.all([
      prismaConselho(), personas(), import("@/lib/collab/realtime"), import("@/lib/estudo/gente"), import("@/lib/scholar/retrieve"), import("@/lib/queue/estudoConselho"),
    ]);
    return {
      db, modelo: modeloReal(), agora: () => Date.now(), ...p,
      publicar: (estudoId, evento, payload) => triggerSafe(canalDoEstudo(estudoId), evento, payload),
      buscar: retrievePapers,
      enfileirar: enfileirarConselho,
      memoria: memoriaDoConselho({ db: db as unknown as EstudoDb }),
      // C6: o conselho ativo adota cada pessoa; cada nó decidido reavalia os gatilhos que ficaram esperando
      aoAtivar: async (estudoId) => { await (await import("./acompanhar/ciclo")).garantirPadrinhos(db as unknown as AcompanharDb, estudoId); },
      aoDecidir: async (estudoId) => { await (await import("./gatilhos")).reavaliarGatilhos(await depsReais(), estudoId); },
    };
  })();
  return _deps;
}

/** Quem está com o estudo aberto agora: os usuários do canal de presença (Pusher REST). Falhou = ninguém. */
async function onlineNoEstudo(estudoId: string): Promise<Set<string>> {
  try {
    const [{ getPusher }, { canalDoEstudo }] = await Promise.all([import("@/lib/collab/realtime"), import("@/lib/estudo/gente")]);
    const pusher = getPusher();
    if (!pusher) return new Set();
    const res = await pusher.get({ path: `/channels/${canalDoEstudo(estudoId)}/users` });
    if (res.status !== 200) return new Set();
    const body = (await res.json()) as { users?: { id: string }[] };
    return new Set((body.users ?? []).map((u) => String(u.id)));
  } catch { return new Set(); }
}

let _ciclo: Promise<DepsCiclo> | null = null;
/** As dependências REAIS do ciclo do acompanhante (C6). O WhatsApp entra na C8. */
export function depsCicloReais(): Promise<DepsCiclo> {
  _ciclo ??= (async (): Promise<DepsCiclo> => {
    const [base, { prisma }, { abrirDmAgente }, { falarComoAgente }, { publicarPusher }, { enfileirarConselho }, { avatarPadraoDe }] = await Promise.all([
      depsReais(), import("@/src/lib/prisma"), import("@/lib/mensagens/abrirDmAgente"), import("@/lib/canal/falarComoAgente"),
      import("@/lib/canal/realtime"), import("@/lib/queue/estudoConselho"), import("@/lib/agents/roster"),
    ]);
    return {
      db: prisma as unknown as AcompanharDb, agora: () => Date.now(), modelo: base.modelo, persona: base.persona, nomeDe: base.nomeDe,
      avatarDe: avatarPadraoDe, publicar: base.publicar, memoria: base.memoria, online: onlineNoEstudo,
      enfileirar: enfileirarConselho,
      dm: async ({ userId, agentKey, nome, avatar, texto }) => {
        const { canalId } = await abrirDmAgente(prisma as never, userId, agentKey, nome);
        return falarComoAgente(prisma as never, publicarPusher, { canalId, agentKey, nome, avatar, texto });
      },
    };
  })();
  return _ciclo;
}
