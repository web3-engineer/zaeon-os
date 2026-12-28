/**
 * #963 PR 2 — o servidor das Mensagens: a batida de presença ("online" / "visto por último"), o silenciar, o "Criar
 * grupo" (só contatos) e o "Estudam com você".
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { baterPresenca, vistosDe, estaOnline, textoVisto, BATIDA_MS, ONLINE_MS } from "@/lib/mensagens/presenca";

const EU = "a".repeat(24), GI = "b".repeat(24), AN = "c".repeat(24), ESTRANHO = "e".repeat(24), BIA = "1".repeat(24);
const DM_GI = "f".repeat(24), GRUPO_ALHEIO = "9".repeat(24), E1 = "2".repeat(24), E2 = "3".repeat(24);
const t = (iso: string) => new Date(iso);

const st: any = {};
vi.mock("@/lib/estudo/rota", () => ({ mesmaOrigem: () => st.origemOk }));
vi.mock("@/lib/canal/server", () => ({
  isObjectId: (v: unknown) => typeof v === "string" && /^[a-f0-9]{24}$/i.test(v),
  sessaoUsuario: async () => st.user,
  agentesDoCanal: async () => [],
  pessoas: async (ids: string[]) => new Map(ids.map((id) => [id, { id, nome: { [GI]: "Giulia", [AN]: "Andressa", [BIA]: "Bia" }[id] ?? "Alguém", avatar: null }])),
  prisma: {
    user: {
      updateMany: async (a: any) => { st.batidas.push(a); return { count: 1 }; },
      findMany: async ({ where }: any) => st.users.filter((u: any) => where.id.in.includes(u.id)),
    },
    canal: {
      findMany: async ({ where }: any) => {
        if (where?.OR?.[0]?.dmCom?.in) {   // a rota do grupo procurando contatos
          const pedidos: string[] = where.OR[0].dmCom.in;
          return st.canais.filter((c: any) => c.dmCom && ((c.ownerId === EU && pedidos.includes(c.dmCom)) || (pedidos.includes(c.ownerId) && c.dmCom === EU)));
        }
        return st.canais;
      },
      findUnique: async ({ where }: any) => st.canais.find((c: any) => c.id === where.id) ?? null,
      create: async ({ data }: any) => { const r = { id: "4".repeat(24), createdAt: new Date(), updatedAt: new Date(), ...data }; st.criados.push(r); return r; },
    },
    canalLeitura: {
      findMany: async ({ where }: any) => st.leituras.filter((l: any) => l.userId === where.userId),
      count: async () => st.leituras.length,
      createMany: async () => ({}),
      upsert: async (a: any) => { st.upserts.push(a); if (st.upsertBate) throw new Error("E11000 duplicate key"); return {}; },
      update: async (a: any) => { st.updates.push(a); return {}; },
    },
    canalMensagem: {
      findFirst: async () => null,
      count: async ({ where }: any) => st.msgs.filter((m: any) => m.canalId === where.canalId).length,
      // #991 PR 2 (item 8): `mencionados.has` = só as que marcam a pessoa com @
      groupBy: async ({ where }: any) => where.OR.map((w: any) => ({ canalId: w.canalId, _count: { _all: st.msgs.filter((m: any) => m.canalId === w.canalId && (!w.mencionados || (m.mencionados ?? []).includes(w.mencionados.has))).length } })),
    },
    estudo: {
      findMany: async ({ where }: any) => where.ownerId ? st.estudos.filter((e: any) => e.ownerId === where.ownerId) : st.estudos.filter((e: any) => where.id.in.includes(e.id)),
    },
    estudoMembro: {
      findMany: async ({ where }: any) => where.userId ? st.membros.filter((m: any) => m.userId === where.userId) : st.membros.filter((m: any) => where.estudoId.in.includes(m.estudoId)),
    },
  },
}));

import { GET as lista } from "./route";
import { POST as silenciar } from "./silenciar/route";
import { POST as grupo } from "./grupo/route";
import { GET as estudam } from "./pessoa/route";

const user = (id: string) => ({ id, name: "Eu", image: null, email: "e@x", role: null });
const post = (fn: (r: Request) => Promise<Response>, body: unknown) => fn(new Request("http://x", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } }));

beforeEach(() => {
  vi.stubEnv("MENSAGENS", "1");
  Object.assign(st, {
    user: user(EU), origemOk: true, batidas: [], criados: [], upserts: [], updates: [], upsertBate: false,
    users: [{ id: GI, vistoEm: t("2026-12-12T14:00:00Z") }],
    canais: [
      { id: DM_GI, ownerId: EU, titulo: "dm", acesso: "privado", membros: [], agentes: [], dmCom: GI, dmAgente: null, createdAt: t("2026-11-01T00:00:00Z"), updatedAt: t("2026-12-01T00:00:00Z") },
      { id: "5".repeat(24), ownerId: AN, titulo: "dm2", acesso: "privado", membros: [], agentes: [], dmCom: EU, dmAgente: null, createdAt: t("2026-11-01T00:00:00Z"), updatedAt: t("2026-11-30T00:00:00Z") },
      { id: GRUPO_ALHEIO, ownerId: ESTRANHO, titulo: "alheio", acesso: "privado", membros: [], agentes: [], dmCom: null, dmAgente: null, createdAt: t("2026-11-01T00:00:00Z"), updatedAt: t("2026-11-01T00:00:00Z") },
    ],
    leituras: [{ canalId: "5".repeat(24), userId: EU, lidoAte: t("2026-01-01T00:00:00Z"), silenciada: true }],
    msgs: [{ canalId: DM_GI }, { canalId: "5".repeat(24) }, { canalId: "5".repeat(24) }],
    // o estudo em que entrei (E2) foi mexido DEPOIS do meu (E1): vem primeiro
    estudos: [{ id: E1, titulo: "Biologia", ownerId: EU, updatedAt: t("2026-11-01T00:00:00Z") }, { id: E2, titulo: "Química", ownerId: BIA, updatedAt: t("2026-12-10T00:00:00Z") }],
    membros: [{ estudoId: E1, userId: GI }, { estudoId: E2, userId: EU }, { estudoId: E2, userId: AN }],
  });
});
afterEach(() => vi.unstubAllEnvs());

describe("lib/mensagens/presenca", () => {
  it("online até 3 min; textoVisto hoje/ontem/data; nunca visto = null", () => {
    const agora = Date.parse("2026-12-12T15:00:00Z");
    expect(estaOnline(new Date(agora - ONLINE_MS + 1000).toISOString(), agora)).toBe(true);
    expect(estaOnline(new Date(agora - ONLINE_MS - 1000).toISOString(), agora)).toBe(false);
    expect(estaOnline(null, agora)).toBe(false);
    expect(estaOnline("lixo", agora)).toBe(false);
    // relógio do aparelho um pouco atrasado: ainda online; muito no futuro: data ruim
    expect(estaOnline(new Date(agora + 30_000).toISOString(), agora)).toBe(true);
    expect(estaOnline(new Date(agora + ONLINE_MS).toISOString(), agora)).toBe(false);
    expect(textoVisto(null)).toBeNull();
    expect(textoVisto("lixo")).toBeNull();
  });
  it("a batida grava no máximo uma vez por minuto (o filtro do updateMany) e nunca derruba", async () => {
    const chamadas: any[] = [];
    const agora = t("2026-12-12T15:00:00Z");
    await baterPresenca({ user: { updateMany: async (a: any) => { chamadas.push(a); }, findMany: async () => [] } }, EU, agora);
    expect(chamadas[0].data).toEqual({ vistoEm: agora, saiuEm: null });
    expect(chamadas[0].where).toEqual({ id: EU, OR: [{ vistoEm: null }, { vistoEm: { isSet: false } }, { vistoEm: { lt: new Date(agora.getTime() - BATIDA_MS) } }, { saiuEm: { gt: new Date(0) } }] });
    await expect(baterPresenca({ user: { updateMany: async () => { throw new Error("caiu"); }, findMany: async () => [] } }, EU)).resolves.toBeUndefined();
  });
  it("vistosDe: ISO de cada um; falha do banco = mapa vazio", async () => {
    const m = await vistosDe({ user: { updateMany: async () => 0, findMany: async () => [{ id: GI, vistoEm: t("2026-12-12T14:00:00Z") }, { id: AN, vistoEm: null }] } }, [GI, AN, GI]);
    expect([...m]).toEqual([[GI, { vistoEm: "2026-12-12T14:00:00.000Z", saiuEm: null }], [AN, { vistoEm: null, saiuEm: null }]]);
    expect((await vistosDe({ user: { updateMany: async () => 0, findMany: async () => { throw new Error("x"); } } }, [GI])).size).toBe(0);
  });
});

describe("GET /api/mensagens (#963 PR 2)", () => {
  it("a lista bate a presença e traz o 'visto por último' de quem tem conversa privada comigo, e o silêncio", async () => {
    const j = await (await lista(new Request("http://x/api/mensagens"))).json();
    expect(st.batidas[0].where.id).toBe(EU);
    const gi = j.conversas.find((c: any) => c.chave === GI);
    const an = j.conversas.find((c: any) => c.chave === AN);
    expect(gi).toMatchObject({ vistoEm: "2026-12-12T14:00:00.000Z" });
    expect(gi.silenciada).toBeUndefined();
    expect(an).toMatchObject({ vistoEm: null, silenciada: true });
  });
  it("conversa com agente silenciada também volta marcada", async () => {
    const AG = "6".repeat(24);
    st.canais.push({ id: AG, ownerId: EU, titulo: "zaeon", acesso: "privado", membros: [], agentes: ["zaeon"], dmCom: null, dmAgente: "zaeon", createdAt: t("2026-11-01T00:00:00Z"), updatedAt: t("2026-11-02T00:00:00Z") });
    st.leituras.push({ canalId: AG, userId: EU, lidoAte: t("2026-01-01T00:00:00Z"), silenciada: true });
    const j = await (await lista(new Request("http://x/api/mensagens"))).json();
    expect(j.agentes.find((a: any) => a.id === AG)).toMatchObject({ silenciada: true });
  });
  it("aba escondida (?fundo=1): o selo responde, mas não conta como online", async () => {
    const j = await (await lista(new Request("http://x/api/mensagens?resumo=2&fundo=1"))).json();
    expect(j.naoLidas).toBe(1);
    expect(st.batidas.length).toBe(0);
  });
  it("o selo (?resumo=2) também bate, e a conversa silenciada fica fora da contagem", async () => {
    const j = await (await lista(new Request("http://x/api/mensagens?resumo=2"))).json();
    expect(st.batidas.length).toBe(1);
    expect(j.naoLidas).toBe(1);   // só a da Giulia; as 2 da conversa silenciada não contam
  });
});

describe("POST /api/mensagens/silenciar", () => {
  it("silencia a conversa que eu leio (cria o cursor se não houver)", async () => {
    const r = await post(silenciar, { canalId: DM_GI, silenciada: true });
    expect(r.status).toBe(200);
    expect(st.upserts[0]).toMatchObject({ where: { canalId_userId: { canalId: DM_GI, userId: EU } }, update: { silenciada: true }, create: { canalId: DM_GI, userId: EU, silenciada: true } });
    // o cursor novo não marca nada como lido
    expect(st.upserts[0].create.lidoAte.getTime()).toBe(0);
  });
  it("o cursor criado ao mesmo tempo por outro pedido (chave única): vira update, sem 500", async () => {
    st.upsertBate = true;
    const r = await post(silenciar, { canalId: DM_GI, silenciada: true });
    expect(r.status).toBe(200);
    expect(st.updates[0]).toEqual({ where: { canalId_userId: { canalId: DM_GI, userId: EU } }, data: { silenciada: true } });
  });
  it("conversa que não leio → 404; corpo ruim → 400; anônimo → 401; outra origem → 403; flag desligada → 404", async () => {
    expect((await post(silenciar, { canalId: GRUPO_ALHEIO, silenciada: true })).status).toBe(404);
    expect((await post(silenciar, { canalId: DM_GI, silenciada: "sim" })).status).toBe(400);
    expect((await post(silenciar, { canalId: "x", silenciada: true })).status).toBe(400);
    st.origemOk = false; expect((await post(silenciar, { canalId: DM_GI, silenciada: true })).status).toBe(403);
    st.origemOk = true; st.user = null; expect((await post(silenciar, { canalId: DM_GI, silenciada: true })).status).toBe(401);
    vi.stubEnv("MENSAGENS", "0"); expect((await post(silenciar, { canalId: DM_GI, silenciada: true })).status).toBe(404);
    expect(st.upserts.length).toBe(0);
  });
});

describe("POST /api/mensagens/grupo", () => {
  it("cria o grupo com os meus contatos (dos dois lados do dmCom), sem agentes, e devolve o item", async () => {
    const r = await post(grupo, { titulo: "  Turma   de bio ", membros: [GI, AN, GI, EU] });
    expect(r.status).toBe(201);
    expect(st.criados[0]).toMatchObject({ ownerId: EU, titulo: "Turma de bio", acesso: "turma", membros: [GI, AN], agentes: [] });
    expect((await r.json()).item).toMatchObject({ tipo: "grupo", titulo: "Turma de bio", naoLidas: 0 });
  });
  it("quem não é contato não entra (400, nada criado)", async () => {
    const r = await post(grupo, { titulo: "x", membros: [GI, ESTRANHO] });
    expect(r.status).toBe(400);
    expect((await r.json()).error).toBe("Só dá para pôr no grupo quem já é seu contato.");
    expect(st.criados.length).toBe(0);
  });
  it("sem nome, sem ninguém, ou mais de 30 → 400", async () => {
    expect((await post(grupo, { titulo: " ", membros: [GI] })).status).toBe(400);
    expect((await post(grupo, { titulo: "x", membros: [] })).status).toBe(400);
    const muitos = Array.from({ length: 31 }, (_, i) => i.toString(16).padStart(24, "0"));
    const r = await post(grupo, { titulo: "x", membros: muitos });
    expect(r.status).toBe(400);
    expect((await r.json()).error).toBe("No máximo 30 pessoas.");   // o teto, não "não é contato"
    expect(st.criados.length).toBe(0);
  });
  it("anônimo → 401; outra origem → 403", async () => {
    st.origemOk = false; expect((await post(grupo, { titulo: "x", membros: [GI] })).status).toBe(403);
    st.origemOk = true; st.user = null; expect((await post(grupo, { titulo: "x", membros: [GI] })).status).toBe(401);
  });
});

describe("GET /api/mensagens/pessoa — Estudam com você", () => {
  it("quem divide um estudo comigo (dono ou membro), uma vez cada, sem eu mesma, com o estudo em comum", async () => {
    const j = await (await estudam()).json();
    expect(j.pessoas).toEqual([
      { userId: BIA, nome: "Bia", avatar: null, estudoId: E2, estudo: "Química" },
      { userId: AN, nome: "Andressa", avatar: null, estudoId: E2, estudo: "Química" },
      { userId: GI, nome: "Giulia", avatar: null, estudoId: E1, estudo: "Biologia" },
    ]);
  });
  it("quem está nos dois estudos fica com o mais recente, mesmo sendo o meu o mais novo", async () => {
    st.estudos[0].updatedAt = t("2026-12-11T00:00:00Z");   // agora o meu (E1) é o mais novo
    st.membros.push({ estudoId: E2, userId: GI });
    const j = await (await estudam()).json();
    expect(j.pessoas.map((p: any) => [p.userId, p.estudoId])).toEqual([[GI, E1], [BIA, E2], [AN, E2]]);
  });
  it("sem estudos → lista vazia; anônimo → 401", async () => {
    st.estudos = []; st.membros = [];
    expect((await (await estudam()).json()).pessoas).toEqual([]);
    st.user = null;
    expect((await estudam()).status).toBe(401);
  });
});
