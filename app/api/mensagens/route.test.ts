/**
 * /api/mensagens (lista + resumo) e /api/mensagens/agente (abre/cria a conversa 1:1 com um agente). Mensagens P1.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const A = "a".repeat(24), B = "b".repeat(24);
const state: { user: any; canais: any[]; msgs: any[]; leituras: any[]; criados: any[]; apagados: string[]; findFirsts: number; groupBys: number } = { user: null, canais: [], msgs: [], leituras: [], criados: [], apagados: [], findFirsts: 0, groupBys: 0 };

vi.mock("@/lib/canal/server", () => ({
  sessaoUsuario: async () => state.user,
  agentesDoCanal: async () => [{ agentKey: "aura", nome: "Aura", avatarUrl: null }, { agentKey: "examiner", nome: "Examiner", avatarUrl: null }],
  pessoas: async (ids: string[]) => new Map(ids.filter((i) => i === B).map((id) => [id, { id, nome: "Giulia", avatar: null }])),
  prisma: {
    canal: {
      findMany: async ({ where }: any) => {
        if (where?.dmAgente) return state.canais.filter((c) => c.ownerId === where.ownerId && c.dmAgente === where.dmAgente).sort((x, y) => x.createdAt - y.createdAt);
        return state.canais;
      },
      create: async ({ data }: any) => { const r = { id: `novo${state.criados.length}`, createdAt: new Date(), updatedAt: new Date(), dmCom: null, ...data }; state.criados.push(r); state.canais.push(r); return r; },
      delete: async ({ where }: any) => { state.apagados.push(where.id); state.canais = state.canais.filter((c) => c.id !== where.id); return {}; },
    },
    canalLeitura: {
      findMany: async ({ where }: any) => state.leituras.filter((l) => l.userId === where.userId && (!where.canalId?.in || where.canalId.in.includes(l.canalId))),
      count: async ({ where }: any) => state.leituras.filter((l) => l.userId === where.userId).length,
      createMany: async ({ data }: any) => { state.leituras.push(...data); return { count: data.length }; },
    },
    canalMensagem: {
      findFirst: async ({ where }: any) => (state.findFirsts++, state.msgs).filter((m) => m.canalId === where.canalId).sort((x, y) => y.createdAt - x.createdAt)[0] ?? null,
      count: async ({ where }: any) => state.msgs.filter((m) => m.canalId === where.canalId && m.autorId !== where.autorId.not && m.autorTipo !== "sistema" && (!where.createdAt || m.createdAt > where.createdAt.gt)).length,
      // #978 PR 2: as não lidas de todas as conversas numa consulta só (OR de um filtro por conversa)
      groupBy: async ({ where }: any) => (state.groupBys++, where.OR).map((w: any) => ({ canalId: w.canalId, _count: { _all: state.msgs.filter((m) => m.canalId === w.canalId && m.autorId !== w.autorId.not && m.autorTipo !== "sistema" && (!w.createdAt || m.createdAt > w.createdAt.gt) && (!w.mencionados || (m.mencionados ?? []).includes(w.mencionados.has))).length } })).filter((r: any) => r._count._all > 0),
    },
  },
}));

import { GET } from "./route";
import { POST } from "./agente/route";

const user = (id: string) => ({ id, name: "Eu", image: null, email: "e@x", role: null });
const get = (q = "") => GET(new Request(`http://x/api/mensagens${q}`));
const abrir = (agentKey: unknown) => POST(new Request("http://x", { method: "POST", body: JSON.stringify({ agentKey }), headers: { "content-type": "application/json" } }));
const t = (iso: string) => new Date(iso);

beforeEach(() => {
  vi.stubEnv("MENSAGENS", "1");
  state.user = user(A); state.criados = []; state.apagados = []; state.findFirsts = 0; state.groupBys = 0;
  // um cursor em OUTRA conversa = a pessoa já usou as Mensagens (não é a primeira vez)
  state.leituras = [{ canalId: "outro", userId: A, lidoAte: t("2026-01-01T00:00:00Z") }];
  state.canais = [
    { id: "p1", ownerId: A, titulo: "dm", acesso: "privado", membros: [], agentes: [], dmCom: B, dmAgente: null, createdAt: t("2026-11-01T00:00:00Z"), updatedAt: t("2026-11-28T10:00:00Z") },
    { id: "x9", ownerId: B, titulo: "alheio", acesso: "privado", membros: [], agentes: [], dmCom: null, dmAgente: null, createdAt: t("2026-11-01T00:00:00Z"), updatedAt: t("2026-11-28T10:00:00Z") },
  ];
  state.msgs = [
    { canalId: "p1", autorTipo: "humano", autorId: B, texto: "oi", createdAt: t("2026-11-28T10:00:00Z") },
    { canalId: "p1", autorTipo: "humano", autorId: B, texto: "tá aí?", createdAt: t("2026-11-28T10:01:00Z") },
    { canalId: "p1", autorTipo: "humano", autorId: A, texto: "sim", createdAt: t("2026-11-28T10:02:00Z") },
  ];
});
afterEach(() => vi.unstubAllEnvs());

describe("GET /api/mensagens", () => {
  it("flag desligada → 404; anônimo → 401", async () => {
    vi.stubEnv("MENSAGENS", "0");
    expect((await get()).status).toBe(404);
    vi.stubEnv("MENSAGENS", "1"); state.user = null;
    expect((await get()).status).toBe(401);
  });
  it("#936: flag desligada, ?resumo=2 → 200 { ligado: false } (sem erro vermelho no console do Laboratório)", async () => {
    vi.stubEnv("MENSAGENS", "0");
    const r = await get("?resumo=2");
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ligado: false });
  });
  it("#936: flag desligada, ?resumo=1 (bundle de antes do deploy) continua 404 — aquele cliente leria 200 como ligada", async () => {
    vi.stubEnv("MENSAGENS", "0");
    expect((await get("?resumo=1")).status).toBe(404);
  });
  it("lista agentes + conversas que eu leio (não as alheias), com não lidas", async () => {
    const j = await (await get()).json();
    expect(j.agentes.map((a: any) => a.chave)).toEqual(["aura", "examiner"]);
    expect(j.conversas.map((c: any) => c.id)).toEqual(["p1"]);
    expect(j.conversas[0]).toMatchObject({ titulo: "Giulia", naoLidas: 2, ultima: { texto: "sim", autorNome: "Você" } });
  });
  it("com cursor de leitura só conta o que veio depois", async () => {
    state.leituras.push({ canalId: "p1", userId: A, lidoAte: t("2026-11-28T10:00:30Z") });
    expect((await (await get()).json()).conversas[0].naoLidas).toBe(1);
  });
  it("?resumo=2 → só o total de não lidas, sem buscar a última mensagem de cada conversa", async () => {
    expect(await (await get("?resumo=2")).json()).toEqual({ naoLidas: 2, eu: A });
    expect(state.findFirsts).toBe(0);
  });
  it("#978 PR 2 (item 14): as não lidas de todas as conversas saem numa consulta só, e a resposta diz o tempo de cada parte", async () => {
    state.canais.push({ id: "p2", ownerId: B, titulo: "dm2", acesso: "privado", membros: [], agentes: [], dmCom: A, dmAgente: null, createdAt: t("2026-11-01T00:00:00Z"), updatedAt: t("2026-11-28T09:00:00Z") });
    state.msgs.push({ canalId: "p2", autorTipo: "humano", autorId: B, texto: "e aí", createdAt: t("2026-11-28T09:00:00Z") });
    const r = await get("?resumo=2");
    expect(await r.json()).toEqual({ naoLidas: 3, eu: A });
    expect(state.groupBys).toBe(1);
    expect(r.headers.get("Server-Timing")).toMatch(/sessao;dur=\d+, canais;dur=\d+, leituras;dur=\d+, contagem;dur=\d+/);
    state.groupBys = 0;
    const l = await get();
    expect((await l.json()).conversas.map((c: any) => [c.id, c.naoLidas])).toEqual([["p1", 2], ["p2", 1]]);
    // #991 PR 2 (item 8): + 1, ao mesmo tempo, para as que me marcam com @ (o "@" na lista)
    expect(state.groupBys).toBe(2);
    expect(l.headers.get("Server-Timing")).toMatch(/ultimas;dur=\d+, nomes;dur=\d+$/);
  });
  it("primeira vez nas Mensagens (nenhum cursor): o histórico antigo NÃO vira não lido — os cursores nascem agora", async () => {
    state.leituras = [];
    const j = await (await get()).json();
    expect(j.conversas[0].naoLidas).toBe(0);
    expect(state.leituras.map((l) => [l.canalId, l.userId])).toEqual([["p1", A]]);
    expect(await (await get("?resumo=2")).json()).toEqual({ naoLidas: 0, eu: A });
  });
  it("conversa de agente duplicada (corrida entre abas): a escondida não conta no selo", async () => {
    state.canais.push(
      { id: "ag1", ownerId: A, titulo: "Aura", acesso: "privado", membros: [], agentes: ["aura"], dmCom: null, dmAgente: "aura", createdAt: t("2026-11-01T00:00:00Z"), updatedAt: t("2026-11-01T00:00:00Z") },
      { id: "ag2", ownerId: A, titulo: "Aura", acesso: "privado", membros: [], agentes: ["aura"], dmCom: null, dmAgente: "aura", createdAt: t("2026-11-02T00:00:00Z"), updatedAt: t("2026-11-02T00:00:00Z") },
    );
    state.msgs.push({ canalId: "ag2", autorTipo: "agente", autorId: "aura", texto: "oi", createdAt: t("2026-11-28T12:00:00Z") });
    expect(await (await get("?resumo=2")).json()).toEqual({ naoLidas: 2, eu: A });
  });
});

describe("POST /api/mensagens/agente", () => {
  it("cria a conversa uma vez; a segunda chamada devolve a mesma", async () => {
    const r1 = await (await abrir("examiner")).json();
    const r2 = await (await abrir("examiner")).json();
    expect(r1.canalId).toBe(r2.canalId);
    expect(state.criados).toHaveLength(1);
    expect(state.criados[0]).toMatchObject({ ownerId: A, titulo: "Examiner", acesso: "privado", membros: [], agentes: ["examiner"], dmAgente: "examiner" });
  });
  it("corrida: outra aba criou antes → apaga a minha e devolve a mais antiga", async () => {
    const velha = { id: "velha", ownerId: A, titulo: "Examiner", acesso: "privado", membros: [], agentes: ["examiner"], dmCom: null, dmAgente: "examiner", createdAt: t("2026-01-01T00:00:00Z"), updatedAt: t("2026-01-01T00:00:00Z") };
    let primeira = true;
    const { prisma } = await import("@/lib/canal/server") as any;
    const orig = prisma.canal.findMany;
    // a 1ª busca não vê nada (a outra aba ainda não gravou); depois a velha aparece
    prisma.canal.findMany = async (a: any) => { if (primeira) { primeira = false; return []; } state.canais.push(velha); prisma.canal.findMany = orig; return orig(a); };
    const j = await (await abrir("examiner")).json();
    expect(j.canalId).toBe("velha");
    expect(state.apagados).toEqual(["novo0"]);
  });
  it("agente que a pessoa não pode chamar → 400", async () => {
    expect((await abrir("hacker")).status).toBe(400);
    expect((await abrir(42)).status).toBe(400);
  });
  it("flag desligada → 404", async () => {
    vi.stubEnv("MENSAGENS", "0");
    expect((await abrir("aura")).status).toBe(404);
  });
});
