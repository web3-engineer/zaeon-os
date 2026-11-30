/**
 * GET/POST /api/canal com as conversas 1:1 de agente das Mensagens (Canal.dmAgente): o Escritório não lista essas
 * conversas, e a auto-criação do primeiro canal (`primeiro: true`) não devolve uma delas.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const A = "a".repeat(24);
const state: { canais: any[]; criados: any[]; wheres: any[] } = { canais: [], criados: [], wheres: [] };
// imita o Mongo: `dmAgente: null` pega null; `isSet: false` pega o campo ausente
const semDmAgente = (c: any, w: any): boolean => {
  const ors = w?.AND?.flatMap((x: any) => x.OR ?? []) ?? [];
  const filtro = ors.filter((o: any) => "dmAgente" in o);
  if (!filtro.length) return true;
  return filtro.some((o: any) => (o.dmAgente === null && c.dmAgente === null) || (o.dmAgente?.isSet === false && !("dmAgente" in c)));
};

vi.mock("@/lib/canal/server", () => ({
  sessaoUsuario: async () => ({ id: A, name: "N", image: null, email: "e@x", role: null }),
  exigirFlag: () => null,
  prisma: {
    canal: {
      findMany: async ({ where, take }: any) => { state.wheres.push(where); return state.canais.filter((c) => semDmAgente(c, where)).slice(0, take ?? 50); },
      findFirst: async ({ where }: any) => { state.wheres.push(where); return state.canais.filter((c) => semDmAgente(c, where))[0] ?? null; },
      create: async ({ data }: any) => { const r = { id: "novo", ...data }; state.criados.push(r); return r; },
    },
  },
}));

import { GET, POST } from "./route";

const normal = { id: "c1", ownerId: A, titulo: "Escritório", acesso: "turma", membros: [], agentes: ["aura"], dmCom: null, dmAgente: null };
const dmAg = { id: "c2", ownerId: A, titulo: "Aura", acesso: "privado", membros: [], agentes: ["aura"], dmCom: null, dmAgente: "aura" };

beforeEach(() => { state.canais = []; state.criados = []; state.wheres = []; });

describe("/api/canal × Mensagens", () => {
  it("GET não lista as conversas 1:1 de agente", async () => {
    state.canais = [dmAg, normal];
    const j = await (await GET()).json();
    expect(j.canais.map((c: any) => c.id)).toEqual(["c1"]);
  });
  it("POST primeiro:true com só uma conversa de agente existente → cria um canal normal", async () => {
    state.canais = [dmAg];
    const r = await POST(new Request("http://x", { method: "POST", body: JSON.stringify({ titulo: "Meu escritório", primeiro: true }), headers: { "content-type": "application/json" } }));
    expect(r.status).toBe(201);
    expect(state.criados).toHaveLength(1);
  });
  it("o filtro vai NA CONSULTA (antes do take): 50 conversas de agente recentes não empurram o escritório pra fora", async () => {
    const { id: _id, dmAgente: _d, ...semCampo } = normal;   // canal antigo, sem o campo dmAgente
    state.canais = [...Array.from({ length: 50 }, (_, i) => ({ ...dmAg, id: `ag${i}` })), { ...semCampo, id: "velho" }];
    const j = await (await GET()).json();
    expect(j.canais.map((c: any) => c.id)).toEqual(["velho"]);
  });
  it("primeiro:true com 10 conversas de agente mais antigas → acha o escritório, não cria outro", async () => {
    state.canais = [...Array.from({ length: 10 }, (_, i) => ({ ...dmAg, id: `ag${i}` })), normal];
    const j = await (await POST(new Request("http://x", { method: "POST", body: JSON.stringify({ titulo: "x", primeiro: true }), headers: { "content-type": "application/json" } }))).json();
    expect(j.canal.id).toBe("c1");
    expect(state.criados).toHaveLength(0);
  });
  it("POST primeiro:true com um canal normal → devolve ele", async () => {
    state.canais = [dmAg, normal];
    const j = await (await POST(new Request("http://x", { method: "POST", body: JSON.stringify({ titulo: "x", primeiro: true }), headers: { "content-type": "application/json" } }))).json();
    expect(j.canal.id).toBe("c1");
    expect(state.criados).toHaveLength(0);
  });
});
