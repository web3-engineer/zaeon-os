/** lib/conselho/fakes.ts — modelo, relógio e fila DE MENTIRA para os testes do Conselho (determinísticos; nada de rede). */
import type { DepsOrq, JobConselho, ModeloConselho } from "./orquestrador";
import { processarJob } from "./orquestrador";
import { conselhoDbEmMemoria } from "./memoriaDb";

export const ATA_FAKE = "### Agenda\n\na\n\n### Team Member Input\n\nb\n\n### Recommendation\n\nc\n\n### Answers\n\nd\n\n### Next Steps\n\ne";
export const FICHA_FAKE = {
  academico: { area: "Computação", conceitos: ["c1", "c2", "c3"], pergunta: "Como fazer?", estadoDaArte: [], lacuna: "L" },
  pratico: { problema: "Falta transporte", publico: "estudantes com cadastro e login", podeVirar: "um site", inovacao: "nova", menorPasso: "Entrevistar 5 colegas" },
  referencias: [{ refId: "produto-web", porque: "é um site" }], hipoteses: [],
};
export const ENV_ON = { ESTUDO_ARTEFATO: "1", ESTUDO_CONSELHO: "1", CONSELHO_RODADAS: "1" };

export type CfgModelo = {
  /** (agentKey, nº do voto daquele agente) → voto */
  voto?: (agentKey: string, n: number) => unknown;
  /** lança nesta chamada (contada a partir de 1) */
  cairNa?: number;
  registro?: (userIds: string[]) => unknown;
};
export function modeloFake(cfg: CfgModelo = {}) {
  const chamadas: { fase: string; agentKey: string; tier: string; system: string; tipo: "texto" | "json" }[] = [];
  const nVoto: Record<string, number> = {};
  const conta = (c: (typeof chamadas)[number]) => {
    chamadas.push(c);
    if (cfg.cairNa && chamadas.length === cfg.cairNa) throw new Error("modelo caiu");
  };
  const modelo: ModeloConselho = {
    async texto(a) {
      conta({ fase: a.fase, agentKey: a.agentKey, tier: a.tier, system: a.system, tipo: "texto" });
      const ultimo = a.mensagens[a.mensagens.length - 1]?.text ?? "";
      if (ultimo.includes('"valor"')) {
        nVoto[a.agentKey] = (nVoto[a.agentKey] ?? 0) + 1;
        return JSON.stringify(cfg.voto?.(a.agentKey, nVoto[a.agentKey]) ?? { valor: "aprova", justificativa: "atende aos meus critérios", opcaoId: /"opcaoId": "([^"]+)"/.exec(ultimo)?.[1] });
      }
      return ultimo.includes("### Agenda") ? ATA_FAKE : `fala de ${a.agentKey} (${a.fase})`;
    },
    async json(a) {
      conta({ fase: a.fase, agentKey: a.agentKey, tier: a.tier, system: a.system, tipo: "json" });
      if (a.fase === "conselho-ficha") return FICHA_FAKE;
      if (a.fase === "conselho-ideia") return { ideias: [{ titulo: `ideia de ${a.agentKey}`, comoFunciona: "assim", porQueENovo: "novo", menorProvaPossivel: "teste" }] };
      if (a.fase === "conselho-ranking") return { ranking: [...a.user.matchAll(/^\(([A-Z])\)/gm)].map((m) => m[1]) };
      if (a.fase === "conselho-ledger") return { progresso: true, emLoop: false, motivo: "" };
      if (a.user.includes('"passos"')) {
        const ids = [...a.user.matchAll(/userId (\w+)/g)].map((m) => m[1]);
        return cfg.registro?.(ids) ?? { motivo: "é o caminho mais curto", consenso: "todos de acordo", hipoteses: ["h1"], passos: ids.map((userId) => ({ userId, passo: "Escrever o resumo do problema", onde: "lição 1 do estudo", prazoDias: 3 })) };
      }
      return { opcoes: [{ titulo: "Opção A", racional: "mais simples" }, { titulo: "Opção B", racional: "mais completa" }] };
    },
  };
  return { modelo, chamadas };
}

export const E1 = "e".repeat(24), DONO = "a".repeat(24), EDITOR = "b".repeat(24), LEITOR = "c".repeat(24), ESTRANHO = "d".repeat(24);
export const ARVORE = [
  { id: "m1", tipo: "modulo", titulo: "Fundamento", filhos: [{ id: "l1", tipo: "licao", titulo: "Lição 1", filhos: [] }, { id: "l2", tipo: "licao", titulo: "Lição 2", filhos: [] }] },
  { id: "m2", tipo: "modulo", titulo: "Prova de conceito", filhos: [{ id: "l3", tipo: "licao", titulo: "Lição 3", filhos: [] }, { id: "l4", tipo: "licao", titulo: "Lição 4", filhos: [] }] },
];

/** Um mundo de teste: banco em memória, relógio que anda, fila que roda quando o teste manda. */
export function mundo(o: { modelo?: CfgModelo; env?: Record<string, string | undefined>; agora?: number; extras?: Partial<DepsOrq> } = {}) {
  let agora = o.agora ?? Date.UTC(2026, 11, 10, 15, 0, 0);
  const db = conselhoDbEmMemoria({
    agora: () => agora,
    estudos: [{ id: E1, ownerId: DONO, titulo: "App de caronas", arvore: ARVORE, dominio: "codigo" }],
    membros: [{ estudoId: E1, userId: EDITOR, papel: "editor" }, { estudoId: E1, userId: LEITOR, papel: "leitor" }],
    users: [{ id: DONO, name: "Ana Souza" }, { id: EDITOR, name: "Bia Lima" }, { id: LEITOR, name: "Caio" }],
  });
  const m = modeloFake(o.modelo);
  const publicados: [string, string, any][] = [];
  const fila: JobConselho[] = [];
  const deps: DepsOrq = {
    db, modelo: m.modelo, agora: () => agora, env: o.env ?? ENV_ON,
    publicar: async (estudoId, evento, payload) => { publicados.push([estudoId, evento, payload]); },
    buscar: async () => ({ papers: [], perSource: [], reachedMin: false }),
    persona: (k) => `PERSONA(${k})`, nomeDe: (k) => k.toUpperCase(),
    enfileirar: async (job) => { fila.push(job); },
    ...o.extras,
  };
  /** roda a fila até esvaziar; devolve os erros (um job que lança não derruba os outros) */
  const rodarFila = async (max = 30) => {
    const erros: Error[] = [];
    for (let i = 0; i < max && fila.length; i++) { try { await processarJob(deps, fila.shift()!); } catch (e) { erros.push(e as Error); } }
    return erros;
  };
  return { db, deps, fila, publicados, rodarFila, chamadas: m.chamadas, avancar: (ms: number) => { agora += ms; }, agora: () => agora };
}

/** Uma MemoryAPI de mentira: guarda as gavetas e filtra pelo escopo EXATO (tenant, ala, sala). */
export function memoriaFake() {
  const gavetas: import("@/lib/agent/memory").Drawer[] = [];
  const leituras: import("@/lib/agent/memory").MemoryScope[] = [];
  const api: import("@/lib/agent/memory").MemoryAPI = {
    async wakeUp(scope, _hint, k = 8) {
      leituras.push(scope);
      return gavetas.filter((g) => g.userId === scope.userId && (!scope.wingKind || g.wing.kind === scope.wingKind) && (!scope.wingLabel || g.wing.label === scope.wingLabel) && (!scope.room || g.room === scope.room))
        .slice(-k).map((g) => ({ ...g, score: 1 }));
    },
    async search() { return []; },
    async write(ds) { gavetas.push(...ds); },
  };
  return { api, gavetas, leituras };
}

/** O mundo do ACOMPANHANTE: o conselho já ativo com os 3 nós decididos, e as dependências do ciclo de mentira. */
export async function mundoCiclo(o: { env?: Record<string, string | undefined>; online?: string[]; contato?: (a: { system: string; texto: string }) => string } = {}) {
  const { montar: montarConselho_ } = await import("./orquestrador");
  const { garantirPadrinhos } = await import("./acompanhar/ciclo");
  const { reavaliarGatilhos } = await import("./gatilhos");
  const w = mundo({ env: { ...ENV_ON, ESTUDO_ACOMPANHAR: "1", ...o.env } });
  w.deps.aoAtivar = async (estudoId) => { await garantirPadrinhos(w.db as never, estudoId); };
  w.deps.aoDecidir = async (estudoId) => { await reavaliarGatilhos(w.deps, estudoId); };
  await montarConselho_(w.deps, E1); await w.rodarFila();
  const jobs: import("./acompanhar/ciclo").JobContato[] = [];
  const dms: { userId: string; agentKey: string; nome: string; texto: string }[] = [];
  const compostos: { system: string; texto: string }[] = [];
  const online = new Set(o.online ?? []);
  const deps: import("./acompanhar/ciclo").DepsCiclo = {
    db: w.db as never, agora: w.agora, env: w.deps.env, online: async () => online,
    enfileirar: async (j) => { jobs.push(j); },
    modelo: { texto: async (a) => { const c = { system: a.system, texto: a.mensagens[0].text }; compostos.push(c); return o.contato ? o.contato(c) : "Oi! Vi que você parou na lição. O que travou: o conteúdo ou o tempo?"; } },
    persona: (k) => `PERSONA(${k})`, nomeDe: (k) => k.toUpperCase(), avatarDe: () => null,
    publicar: async (estudoId, evento, payload) => { w.publicados.push([estudoId, evento, payload]); },
    dm: async (a) => { dms.push(a); },
  };
  return { ...w, ciclo: deps, jobs, dms, compostos, online };
}
