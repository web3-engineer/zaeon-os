/**
 * #972 — a lista do servidor manda os agentes de cada grupo (Canal.agentes) e a prévia curta do aviso de entrada.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const EU = "a".repeat(24), GI = "b".repeat(24), GRUPO = "9".repeat(24);
const t = (iso: string) => new Date(iso);

const st: any = {};
vi.mock("@/lib/mensagens/presenca", () => ({ baterPresenca: async () => undefined, vistosDe: async () => new Map() }));
vi.mock("@/lib/canal/server", () => ({
  isObjectId: (v: unknown) => typeof v === "string" && /^[a-f0-9]{24}$/i.test(v),
  sessaoUsuario: async () => st.user,
  agentesDoCanal: async () => [{ agentKey: "zaeon", nome: "Zaeon", avatarUrl: "/z.webp" }, { agentKey: "aura", nome: "Aura", avatarUrl: null }],
  pessoas: async (ids: string[]) => new Map(ids.map((id) => [id, { id, nome: id === GI ? "Giulia" : "Alguém", avatar: null }])),
  prisma: {
    canal: { findMany: async () => st.canais },
    canalLeitura: { findMany: async () => [], count: async () => 1, createMany: async () => ({}) },
    canalMensagem: {
      findFirst: async () => ({ autorTipo: "sistema", autorId: "", texto: "Giulia aceitou o convite e entrou na conversa", createdAt: t("2026-12-01T00:00:00Z") }),
      count: async () => 0,
      groupBy: async () => [],
    },
  },
}));

import { GET } from "./route";

beforeEach(() => {
  vi.stubEnv("MENSAGENS", "1");
  Object.assign(st, {
    user: { id: EU, name: "Eu", image: null, email: "e@x", role: null },
    canais: [{ id: GRUPO, ownerId: EU, titulo: "zaeon explica", acesso: "privado", membros: [GI], agentes: ["zaeon"], dmCom: null, dmAgente: null, createdAt: t("2026-11-01T00:00:00Z"), updatedAt: t("2026-12-01T00:00:00Z") }],
  });
});
afterEach(() => vi.unstubAllEnvs());

describe("#972 · GET /api/mensagens", () => {
  it("o grupo vem com os agentes dele e a prévia curta do aviso", async () => {
    const r = await GET(new Request("http://x/api/mensagens"));
    const j = await r.json();
    const g = j.conversas.find((c: any) => c.id === GRUPO);
    expect(g.agentesNoGrupo).toEqual([{ chave: "zaeon", nome: "Zaeon", avatar: "/z.webp" }]);
    expect(g.ultima.texto).toBe("Giulia entrou na conversa");
    expect(g.ultima.autorNome).toBe("");
  });

  it("a fileira de agentes vem em ordem fixa, com a Aura primeiro", async () => {
    const j = await (await GET(new Request("http://x/api/mensagens"))).json();
    expect(j.agentes.map((a: any) => a.chave)).toEqual(["aura", "zaeon"]);
  });
});
