/**
 * /api/mensagens (lista + resumo) e /api/mensagens/agente (abre/cria a conversa 1:1 com um agente). Mensagens P1.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const A = "a".repeat(24), B = "b".repeat(24);
const state: { user: any; canais: any[]; msgs: any[]; leituras: any[]; criados: any[] } = { user: null, canais: [], msgs: [], leituras: [], criados: [] };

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
    },
    canalLeitura: { findMany: async () => state.leituras },
    canalMensagem: {
      findFirst: async ({ where }: any) => state.msgs.filter((m) => m.canalId === where.canalId).sort((x, y) => y.createdAt - x.createdAt)[0] ?? null,
      count: async ({ where }: any) => state.msgs.filter((m) => m.canalId === where.canalId && m.autorId !== where.autorId.not && m.autorTipo !== "sistema" && (!where.createdAt || m.createdAt > where.createdAt.gt)).length,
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
  state.user = user(A); state.criados = []; state.leituras = [];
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
  it("lista agentes + conversas que eu leio (não as alheias), com não lidas", async () => {
    const j = await (await get()).json();
    expect(j.agentes.map((a: any) => a.chave)).toEqual(["aura", "examiner"]);
    expect(j.conversas.map((c: any) => c.id)).toEqual(["p1"]);
    expect(j.conversas[0]).toMatchObject({ titulo: "Giulia", naoLidas: 2, ultima: { texto: "sim", autorNome: "Você" } });
  });
  it("com cursor de leitura só conta o que veio depois", async () => {
    state.leituras = [{ canalId: "p1", userId: A, lidoAte: t("2026-11-28T10:00:30Z") }];
    expect((await (await get()).json()).conversas[0].naoLidas).toBe(1);
  });
  it("?resumo=1 → só o total de não lidas", async () => {
    expect(await (await get("?resumo=1")).json()).toEqual({ naoLidas: 2 });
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
  it("agente que a pessoa não pode chamar → 400", async () => {
    expect((await abrir("hacker")).status).toBe(400);
    expect((await abrir(42)).status).toBe(400);
  });
  it("flag desligada → 404", async () => {
    vi.stubEnv("MENSAGENS", "0");
    expect((await abrir("aura")).status).toBe(404);
  });
});
