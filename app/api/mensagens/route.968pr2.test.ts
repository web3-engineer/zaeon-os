/**
 * #968 PR 2 — o servidor do "Fixar conversa": a rota POST /api/mensagens/fixar (no máximo 5) e a lista devolvendo
 * `fixada`.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { MAX_FIXADAS, TEXTO_LIMITE_FIXADAS } from "@/lib/mensagens/lista";

const EU = "a".repeat(24), GI = "b".repeat(24), ESTRANHO = "e".repeat(24);
const DM_GI = "f".repeat(24), GRUPO = "9".repeat(24), GRUPO_ALHEIO = "8".repeat(24);
const t = (iso: string) => new Date(iso);

const st: any = {};
vi.mock("@/lib/estudo/rota", () => ({ mesmaOrigem: () => st.origemOk }));
vi.mock("@/lib/mensagens/presenca", () => ({ baterPresenca: async () => undefined, vistosDe: async () => new Map() }));
vi.mock("@/lib/canal/server", () => ({
  isObjectId: (v: unknown) => typeof v === "string" && /^[a-f0-9]{24}$/i.test(v),
  sessaoUsuario: async () => st.user,
  agentesDoCanal: async () => [],
  pessoas: async (ids: string[]) => new Map(ids.map((id) => [id, { id, nome: id === GI ? "Giulia" : "Alguém", avatar: null }])),
  prisma: {
    canal: {
      findMany: async () => st.canais,
      findUnique: async ({ where }: any) => st.canais.find((c: any) => c.id === where.id) ?? null,
    },
    canalLeitura: {
      findMany: async ({ where }: any) => st.leituras.filter((l: any) => l.userId === where.userId),
      count: async ({ where }: any) => {
        st.contagens.push(where);
        if (where?.fixada) return st.fixadasOutras;
        return st.leituras.length;
      },
      createMany: async () => ({}),
      upsert: async (a: any) => { st.upserts.push(a); if (st.upsertBate) throw new Error("E11000 duplicate key"); return {}; },
      update: async (a: any) => { st.updates.push(a); return {}; },
    },
    canalMensagem: { findFirst: async () => null, count: async () => 0, groupBy: async () => [] },
  },
}));

import { GET as lista } from "./route";
import { POST as fixar } from "./fixar/route";

const post = (body: unknown) => fixar(new Request("http://x", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } }));

beforeEach(() => {
  vi.stubEnv("MENSAGENS", "1");
  Object.assign(st, {
    user: { id: EU, name: "Eu", image: null, email: "e@x", role: null }, origemOk: true,
    upserts: [], updates: [], contagens: [], upsertBate: false, fixadasOutras: 0,
    canais: [
      { id: DM_GI, ownerId: EU, titulo: "dm", acesso: "privado", membros: [], agentes: [], dmCom: GI, dmAgente: null, createdAt: t("2026-11-01T00:00:00Z"), updatedAt: t("2026-12-01T00:00:00Z") },
      { id: GRUPO, ownerId: EU, titulo: "Turma", acesso: "privado", membros: [GI], agentes: [], dmCom: null, dmAgente: null, createdAt: t("2026-11-01T00:00:00Z"), updatedAt: t("2026-11-30T00:00:00Z") },
      { id: GRUPO_ALHEIO, ownerId: ESTRANHO, titulo: "alheio", acesso: "privado", membros: [], agentes: [], dmCom: null, dmAgente: null, createdAt: t("2026-11-01T00:00:00Z"), updatedAt: t("2026-11-01T00:00:00Z") },
    ],
    leituras: [{ canalId: GRUPO, userId: EU, lidoAte: t("2026-01-01T00:00:00Z"), fixada: true }],
  });
});
afterEach(() => vi.unstubAllEnvs());

describe("POST /api/mensagens/fixar", () => {
  it("fixa: grava no cursor de leitura de quem fixou (sem marcar nada como lido)", async () => {
    const r = await post({ canalId: DM_GI, fixada: true });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true, fixada: true });
    expect(st.upserts[0]).toEqual({
      where: { canalId_userId: { canalId: DM_GI, userId: EU } },
      create: { canalId: DM_GI, userId: EU, lidoAte: new Date(0), fixada: true },
      update: { fixada: true },
    });
    // a conta das outras fixadas não inclui esta
    expect(st.contagens[0]).toEqual({ userId: EU, fixada: true, canalId: { not: DM_GI } });
  });

  it(`no máximo ${MAX_FIXADAS}: a 6ª responde 409 com o texto que a tela mostra, e nada é gravado`, async () => {
    st.fixadasOutras = MAX_FIXADAS;
    const r = await post({ canalId: DM_GI, fixada: true });
    expect(r.status).toBe(409);
    expect((await r.json()).error).toBe(TEXTO_LIMITE_FIXADAS);
    expect(st.upserts).toHaveLength(0);
    st.fixadasOutras = MAX_FIXADAS - 1;
    expect((await post({ canalId: DM_GI, fixada: true })).status).toBe(200);
  });

  it("desafixar não conta o limite", async () => {
    st.fixadasOutras = 99;
    expect((await post({ canalId: GRUPO, fixada: false })).status).toBe(200);
    expect(st.contagens).toHaveLength(0);
    expect(st.upserts[0].update).toEqual({ fixada: false });
  });

  it("corrida na chave única vira update", async () => {
    st.upsertBate = true;
    expect((await post({ canalId: DM_GI, fixada: true })).status).toBe(200);
    expect(st.updates[0]).toEqual({ where: { canalId_userId: { canalId: DM_GI, userId: EU } }, data: { fixada: true } });
  });

  it("recusa: conversa alheia 404, corpo inválido 400, outra origem 403, sem login 401, flag desligada 404", async () => {
    expect((await post({ canalId: GRUPO_ALHEIO, fixada: true })).status).toBe(404);
    expect((await post({ canalId: DM_GI, fixada: "sim" })).status).toBe(400);
    expect((await post({ canalId: "x", fixada: true })).status).toBe(400);
    st.origemOk = false; expect((await post({ canalId: DM_GI, fixada: true })).status).toBe(403);
    st.origemOk = true; st.user = null; expect((await post({ canalId: DM_GI, fixada: true })).status).toBe(401);
    vi.stubEnv("MENSAGENS", "0"); expect((await post({ canalId: DM_GI, fixada: true })).status).toBe(404);
  });
});

describe("GET /api/mensagens devolve `fixada`", () => {
  it("só nas conversas que eu fixei", async () => {
    const j = await (await lista(new Request("http://x/api/mensagens"))).json();
    const porId = new Map(j.conversas.map((c: any) => [c.id, c]));
    expect((porId.get(GRUPO) as any).fixada).toBe(true);
    expect((porId.get(DM_GI) as any).fixada).toBeUndefined();
  });
});
