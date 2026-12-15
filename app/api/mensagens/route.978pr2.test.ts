/**
 * #978 PR 2 (item 10) — arquivar e "apagar conversa" (só para mim): as rotas POST /api/mensagens/arquivar e
 * /api/mensagens/apagar, e a lista escondendo o que deve (e mostrando de volta quando chega mensagem nova).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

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
      count: async () => st.leituras.length,
      createMany: async () => ({}),
      upsert: async (a: any) => { st.upserts.push(a); if (st.upsertBate) throw new Error("E11000 duplicate key"); return {}; },
      update: async (a: any) => { st.updates.push(a); return {}; },
    },
    canalMensagem: {
      findFirst: async ({ where }: any) => st.ultimas[where.canalId] ?? null,
      count: async () => 0,
      groupBy: async () => st.naoLidas.map(([canalId, n]: [string, number]) => ({ canalId, _count: { _all: n } })),
    },
  },
}));

import { GET as lista } from "./route";
import { POST as arquivar } from "./arquivar/route";
import { POST as apagar } from "./apagar/route";

const post = (fn: (r: Request) => Promise<Response>, body: unknown) => fn(new Request("http://x", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } }));
const ler = async () => (await lista(new Request("http://x/api/mensagens"))).json();
const ultima = (texto: string, iso: string, o: object = {}) => ({ autorTipo: "humano", autorId: GI, texto, createdAt: t(iso), apagadaEm: null, apagadaPara: [], ...o });

beforeEach(() => {
  vi.stubEnv("MENSAGENS", "1");
  Object.assign(st, {
    user: { id: EU, name: "Eu", image: null, email: "e@x", role: null }, origemOk: true,
    upserts: [], updates: [], upsertBate: false, naoLidas: [],
    canais: [
      { id: DM_GI, ownerId: EU, titulo: "dm", acesso: "privado", membros: [], agentes: [], dmCom: GI, dmAgente: null, createdAt: t("2026-11-01T00:00:00Z"), updatedAt: t("2026-12-01T00:00:00Z") },
      { id: GRUPO, ownerId: EU, titulo: "Turma", acesso: "privado", membros: [GI], agentes: [], dmCom: null, dmAgente: null, createdAt: t("2026-11-01T00:00:00Z"), updatedAt: t("2026-11-30T00:00:00Z") },
      { id: GRUPO_ALHEIO, ownerId: ESTRANHO, titulo: "alheio", acesso: "privado", membros: [], agentes: [], dmCom: null, dmAgente: null, createdAt: t("2026-11-01T00:00:00Z"), updatedAt: t("2026-11-01T00:00:00Z") },
    ],
    leituras: [],
    ultimas: { [DM_GI]: ultima("oi", "2026-12-10T10:00:00Z"), [GRUPO]: ultima("bora", "2026-12-09T10:00:00Z") },
  });
});
afterEach(() => vi.unstubAllEnvs());

describe("POST /api/mensagens/arquivar", () => {
  it("arquiva no meu cursor e desafixa (como no WhatsApp); desarquivar só tira a marca", async () => {
    expect(await (await post(arquivar, { canalId: DM_GI, arquivada: true })).json()).toEqual({ ok: true, arquivada: true });
    expect(st.upserts[0]).toEqual({
      where: { canalId_userId: { canalId: DM_GI, userId: EU } },
      create: { canalId: DM_GI, userId: EU, lidoAte: new Date(0), arquivada: true, fixada: false },
      update: { arquivada: true, fixada: false },
    });
    await post(arquivar, { canalId: DM_GI, arquivada: false });
    expect(st.upserts[1].update).toEqual({ arquivada: false });
  });
  it("recusa: conversa alheia 404, corpo inválido 400, outra origem 403, sem login 401", async () => {
    expect((await post(arquivar, { canalId: GRUPO_ALHEIO, arquivada: true })).status).toBe(404);
    expect((await post(arquivar, { canalId: DM_GI, arquivada: "sim" })).status).toBe(400);
    st.origemOk = false;
    expect((await post(arquivar, { canalId: DM_GI, arquivada: true })).status).toBe(403);
    st.origemOk = true; st.user = null;
    expect((await post(arquivar, { canalId: DM_GI, arquivada: true })).status).toBe(401);
    expect(st.upserts).toHaveLength(0);
  });
  it("corrida na chave única vira update", async () => {
    st.upsertBate = true;
    expect((await post(arquivar, { canalId: DM_GI, arquivada: true })).status).toBe(200);
    expect(st.updates[0].data).toEqual({ arquivada: true, fixada: false });
  });
});

describe("POST /api/mensagens/apagar (só para mim)", () => {
  it("guarda apagadaAte = lidoAte = agora no MEU cursor, desafixa e desarquiva; não mexe nas mensagens", async () => {
    const r = await post(apagar, { canalId: GRUPO });
    expect(r.status).toBe(200);
    const u = st.upserts[0];
    expect(u.where).toEqual({ canalId_userId: { canalId: GRUPO, userId: EU } });
    expect(u.update.apagadaAte).toBeInstanceOf(Date);
    expect(u.update.lidoAte).toEqual(u.update.apagadaAte);
    expect(u.update).toMatchObject({ fixada: false, arquivada: false });
  });
  it("recusa: conversa alheia 404, id inválido 400, outra origem 403", async () => {
    expect((await post(apagar, { canalId: GRUPO_ALHEIO })).status).toBe(404);
    expect((await post(apagar, { canalId: "nope" })).status).toBe(400);
    st.origemOk = false;
    expect((await post(apagar, { canalId: GRUPO })).status).toBe(403);
    expect(st.upserts).toHaveLength(0);
  });
});

describe("GET /api/mensagens esconde o arquivado e o apagado", () => {
  it("arquivada sai de 'Conversas' e vai para 'arquivadas'; com mensagem nova, volta sozinha", async () => {
    st.leituras = [{ canalId: DM_GI, userId: EU, lidoAte: t("2026-12-11T00:00:00Z"), arquivada: true }];
    let j = await ler();
    expect(j.conversas.map((c: any) => c.id)).toEqual([GRUPO]);
    expect(j.arquivadas.map((c: any) => [c.id, c.arquivada])).toEqual([[DM_GI, true]]);
    st.naoLidas = [[DM_GI, 1]];
    j = await ler();
    expect(j.conversas.map((c: any) => c.id)).toContain(DM_GI);
    expect(j.arquivadas).toEqual([]);
  });
  it("apagada para mim some (e não vai para arquivadas); mensagem depois do apagar traz de volta, só com a nova", async () => {
    st.leituras = [{ canalId: GRUPO, userId: EU, lidoAte: t("2026-12-09T12:00:00Z"), apagadaAte: t("2026-12-09T12:00:00Z") }];
    let j = await ler();
    expect(j.conversas.map((c: any) => c.id)).toEqual([DM_GI]);
    expect(j.arquivadas).toEqual([]);
    st.ultimas[GRUPO] = ultima("voltei", "2026-12-12T10:00:00Z");
    j = await ler();
    expect(j.conversas.find((c: any) => c.id === GRUPO)?.ultima?.texto).toContain("voltei");
  });
  it("a última apagada para todos (ou só para mim) aparece como 'Mensagem apagada' na prévia", async () => {
    st.ultimas[DM_GI] = ultima("segredo", "2026-12-10T10:00:00Z", { apagadaEm: t("2026-12-10T11:00:00Z") });
    st.ultimas[GRUPO] = ultima("outro segredo", "2026-12-09T10:00:00Z", { apagadaPara: [EU] });
    const j = await ler();
    const txt = JSON.stringify(j);
    expect(txt).not.toContain("segredo");
    expect(j.conversas.find((c: any) => c.id === DM_GI)?.ultima?.texto).toContain("Mensagem apagada");
  });
});
