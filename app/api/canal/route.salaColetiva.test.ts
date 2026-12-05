/**
 * GET/POST /api/canal × estudo coletivo: o canal da turma de uma sala (Canal.salaColetivaId) mora na sala, não no
 * Escritório — não aparece na lista e a auto-criação do primeiro canal não devolve ele.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const A = "a".repeat(24);
const state: { canais: any[]; wheres: any[] } = { canais: [], wheres: [] };
// imita o Mongo: `salaColetivaId: null` pega null; `isSet: false` pega o campo ausente
const passa = (c: any, w: any): boolean => (w?.AND ?? []).every((cond: any) => {
  const ors = cond.OR ?? [];
  if (ors.some((o: any) => "salaColetivaId" in o)) return c.salaColetivaId == null;
  if (ors.some((o: any) => "dmAgente" in o)) return c.dmAgente == null;
  if ("ownerId" in cond) return c.ownerId === cond.ownerId;
  return true;
});

vi.mock("@/lib/canal/server", () => ({
  sessaoUsuario: async () => ({ id: A, name: "N", image: null, email: "e@x", role: null }),
  exigirFlag: () => null,
  prisma: {
    canal: {
      findMany: async () => state.canais,
      findFirst: async ({ where }: any) => { state.wheres.push(where); return state.canais.filter((c) => passa(c, where))[0] ?? null; },
      create: async ({ data }: any) => ({ id: "novo", ...data }),
    },
  },
}));

import { GET, POST } from "./route";

const sala = { id: "c0", ownerId: A, titulo: "Turma · Cálculo", acesso: "turma", membros: [], agentes: ["aura"], dmCom: null, dmAgente: null, salaColetivaId: "s".repeat(24) };
const normal = { id: "c1", ownerId: A, titulo: "Escritório", acesso: "turma", membros: [], agentes: ["aura"], dmCom: null, dmAgente: null };

beforeEach(() => { state.canais = []; state.wheres = []; });

describe("/api/canal × estudo coletivo", () => {
  it("GET não lista o canal da turma de uma sala", async () => {
    state.canais = [sala, normal];
    const j = await (await GET()).json();
    expect(j.canais.map((c: any) => c.id)).toEqual(["c1"]);
  });
  it("auto-criação (primeiro: true) não devolve o canal da sala como 'o meu canal'", async () => {
    state.canais = [sala];
    const r = await POST(new Request("http://x/api/canal", { method: "POST", body: JSON.stringify({ titulo: "Meu", primeiro: true }) }));
    const j = await r.json();
    expect(j.canal?.id ?? j.id).not.toBe("c0");
  });
});
