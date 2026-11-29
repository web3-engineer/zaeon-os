/** #663: a rota das conversas — só a conta logada, e o apagar leva as sub-conversas e as mensagens. */
import { describe, it, expect, vi, beforeEach } from "vitest";

const m = vi.hoisted(() => ({
  userId: "u1" as string | null,
  conv: { findMany: vi.fn(), findFirst: vi.fn(), create: vi.fn(), update: vi.fn(), deleteMany: vi.fn() },
  msg: { deleteMany: vi.fn(), findMany: vi.fn(), createMany: vi.fn() },
  est: { findMany: vi.fn() },
  mem: { findMany: vi.fn() },
}));
vi.mock("next-auth", () => ({ getServerSession: async () => (m.userId ? { user: { email: "a@b.c" } } : null) }));
vi.mock("@/src/lib/auth", () => ({ authOptions: {} }));
vi.mock("@/src/lib/prisma", () => ({ prisma: {
  user: { findUnique: async () => (m.userId ? { id: m.userId } : null) },
  conversation: m.conv, chatMessage: m.msg, estudo: m.est, estudoMembro: m.mem,
} }));
import { DELETE, GET, POST, PUT } from "./route";

const del = (qs: string) => DELETE(new Request(`http://x/api/ai/conversas?${qs}`, { method: "DELETE" }));
const put = (b: unknown) => PUT(new Request("http://x", { method: "PUT", body: JSON.stringify(b) }));
beforeEach(() => {
  m.userId = "u1";
  for (const f of [...Object.values(m.conv), ...Object.values(m.msg), ...Object.values(m.est), ...Object.values(m.mem)]) f.mockReset();
  delete process.env.ESTUDO_ARTEFATO;
});

describe("POST: subir uma conversa antiga", () => {
  const post = (b: unknown) => POST(new Request("http://x", { method: "POST", body: JSON.stringify(b) }));
  const base = { surface: "estudos", scopeId: "t1", titulo: "java" };
  const msg = (role: string, text: string, at: number) => ({ role, text, at });
  const gravadas = () => m.msg.createMany.mock.calls[0]?.[0].data.map((d: { text: string }) => d.text) ?? [];
  beforeEach(() => {
    m.conv.findFirst.mockResolvedValue({ id: "c1", title: null });
    m.msg.findMany.mockResolvedValue([]);
  });

  it("sem login: 401, e nada é gravado", async () => {
    m.userId = null;
    expect((await post({ ...base, mensagens: [msg("user", "oi", 1)] })).status).toBe(401);
    expect(m.msg.createMany).not.toHaveBeenCalled();
  });
  it("conversa nova: grava as mensagens no horário delas e guarda o título", async () => {
    const r = await post({ ...base, mensagens: [msg("user", "oi", 5), msg("assistant", "olá", 6)] });
    expect(await r.json()).toEqual({ ok: true, novas: 2 });
    expect(gravadas()).toEqual(["oi", "olá"]);
    expect(m.msg.createMany.mock.calls[0][0].data[0].at).toEqual(new Date(5));
    expect(m.conv.update.mock.calls[0][0].data.title).toBe("java");
  });
  it("enviar de novo não repete, e a mesma frase dita duas vezes continua valendo", async () => {
    m.msg.findMany.mockResolvedValue([{ role: "user", text: "oi", at: new Date(5) }]);
    const r = await post({ ...base, mensagens: [msg("user", "oi", 5), msg("assistant", "olá", 6)] });
    expect((await r.json()).novas).toBe(0);
    m.msg.findMany.mockResolvedValue([{ role: "user", text: "oi", at: new Date(50) }]);
    const r2 = await post({ ...base, mensagens: [msg("user", "oi", 5), msg("user", "oi", 6)] });
    expect((await r2.json()).novas).toBe(1);
  });
  it("o que é mais novo que a primeira mensagem do servidor não entra: já foi gravado, ou foi cortado", async () => {
    m.msg.findMany.mockResolvedValue([{ role: "user", text: "depois", at: new Date(10) }]);
    await post({ ...base, mensagens: [msg("user", "antes", 5), msg("assistant", "regenerada e cortada", 20)] });
    expect(gravadas()).toEqual(["antes"]);
  });
  it("o título do servidor vale: pode ter sido renomeada em outro aparelho", async () => {
    m.conv.findFirst.mockResolvedValue({ id: "c1", title: "novo nome" });
    await post({ ...base, mensagens: [msg("user", "oi", 5)] });
    for (const c of m.conv.update.mock.calls) expect(c[0].data.title).toBeUndefined();
  });
  it("corpo inválido: 400; falha do banco: 500, e o navegador guarda a cópia", async () => {
    expect((await post({ surface: "x", scopeId: "t1", mensagens: [] })).status).toBe(400);
    expect((await post({ surface: "estudos", scopeId: "t1" })).status).toBe(400);
    m.msg.findMany.mockRejectedValue(new Error("db"));
    expect((await post({ ...base, mensagens: [msg("user", "oi", 5)] })).status).toBe(500);
  });
});

describe("/api/ai/conversas", () => {
  it("sem login: 401 em tudo, e o banco não é tocado", async () => {
    m.userId = null;
    expect((await GET(new Request("http://x?surface=estudos"))).status).toBe(401);
    expect((await put({ surface: "estudos", scopeId: "t1" })).status).toBe(401);
    expect((await del("surface=estudos&scopeId=t1")).status).toBe(401);
    expect(m.conv.findMany).not.toHaveBeenCalled();
    expect(m.conv.deleteMany).not.toHaveBeenCalled();
  });
  it("só aceita as salas do chat", async () => {
    expect((await GET(new Request("http://x?surface=whatsapp"))).status).toBe(400);
    expect((await del("surface=whatsapp&scopeId=t1")).status).toBe(400);
  });
  it("lista só a conta, só o que tem título e mensagens", async () => {
    m.conv.findMany.mockResolvedValue([{ scopeId: "t1", title: "java", parentScopeId: "m", contextoHerdado: "fio", createdAt: new Date(1), updatedAt: new Date(2) }]);
    const r = await GET(new Request("http://x?surface=estudos"));
    expect((await r.json()).conversas).toEqual([{ id: "t1", titulo: "java", parentId: "m", contexto: "fio", criadaEm: 1, tocadaEm: 2 }]);
    expect(m.conv.findMany.mock.calls[0]![0].where).toMatchObject({ userId: "u1", surface: "estudos", scopeId: { not: null }, title: { not: null }, messages: { some: {} } });
  });
  it("estudo como artefato: ?estudoId=&noId= lista só as MINHAS conversas daquela lição", async () => {
    const E = "a".repeat(24);
    m.conv.findMany.mockResolvedValue([{ scopeId: "t9", title: "crânio", parentScopeId: null, contextoHerdado: null, createdAt: new Date(1), updatedAt: new Date(2) }]);
    const r = await GET(new Request(`http://x?surface=estudos&estudoId=${E}&noId=l11`));
    expect((await r.json()).conversas).toEqual([{ id: "t9", titulo: "crânio", criadaEm: 1, tocadaEm: 2 }]);
    expect(m.conv.findMany.mock.calls[0]![0].where).toMatchObject({ userId: "u1", surface: "estudos", estudoId: E, noId: "l11", scopeId: { not: null } });
    m.conv.findMany.mockClear();
    await GET(new Request(`http://x?surface=estudos&estudoId=${E}`));
    const w = m.conv.findMany.mock.calls[0]![0].where;
    expect(w).toMatchObject({ userId: "u1", estudoId: E });
    expect("noId" in w).toBe(false);
  });
  it("?estudoId= (sem noId), flag ligada: cada conversa diz a lição dela (noId), pra sala achar as que ficaram sem lugar", async () => {
    process.env.ESTUDO_ARTEFATO = "1";
    const E = "a".repeat(24);
    m.conv.findMany.mockResolvedValue([
      { scopeId: "t1", title: "a", parentScopeId: null, contextoHerdado: null, noId: "l1", createdAt: new Date(1), updatedAt: new Date(2) },
      { scopeId: "t2", title: "b", parentScopeId: null, contextoHerdado: null, noId: null, createdAt: new Date(1), updatedAt: new Date(2) },
    ]);
    const r = await GET(new Request(`http://x?surface=estudos&estudoId=${E}`));
    expect((await r.json()).conversas.map((c: any) => [c.id, c.noId])).toEqual([["t1", "l1"], ["t2", undefined]]);
    expect(m.conv.findMany.mock.calls[0]![0].select).toMatchObject({ noId: true });
  });
  it("a lista de sempre (sem estudoId) não traz noId", async () => {
    m.conv.findMany.mockResolvedValue([{ scopeId: "t1", title: "a", parentScopeId: null, contextoHerdado: null, noId: "l1", createdAt: new Date(1), updatedAt: new Date(2) }]);
    const r = await GET(new Request("http://x?surface=estudos"));
    expect("noId" in (await r.json()).conversas[0]).toBe(false);
  });
  it("sem os filtros, nada muda: a consulta não fala de estudo", async () => {
    m.conv.findMany.mockResolvedValue([]);
    await GET(new Request("http://x?surface=estudos"));
    const w = m.conv.findMany.mock.calls[0]![0].where;
    expect("estudoId" in w || "noId" in w).toBe(false);
  });
  it("estudoId que não é ObjectId, ou noId ruim = 400 sem tocar no banco", async () => {
    for (const qs of ["estudoId=xyz", `estudoId=${"a".repeat(24)}&noId=com%20espa%C3%A7o`, `noId=l1`]) {
      expect((await GET(new Request(`http://x?surface=estudos&${qs}`))).status).toBe(400);
    }
    expect(m.conv.findMany).not.toHaveBeenCalled();
  });
  it("apagar leva a conversa, as sub-conversas e as mensagens, só da própria conta", async () => {
    m.conv.findMany.mockResolvedValue([{ id: "c1" }, { id: "c2" }]);
    expect((await del("surface=estudos&scopeId=t1")).status).toBe(200);
    expect(m.conv.findMany.mock.calls[0]![0].where).toEqual({ userId: "u1", surface: "estudos", OR: [{ scopeId: "t1" }, { parentScopeId: "t1" }] });
    expect(m.msg.deleteMany).toHaveBeenCalledWith({ where: { conversationId: { in: ["c1", "c2"] } } });
    expect(m.conv.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ["c1", "c2"] }, userId: "u1" } });
  });
  it("conversa de outra conta: nada é apagado", async () => {
    m.conv.findMany.mockResolvedValue([]);
    expect((await del("surface=estudos&scopeId=t1")).status).toBe(200);
    expect(m.msg.deleteMany).not.toHaveBeenCalled();
    expect(m.conv.deleteMany).not.toHaveBeenCalled();
  });
  it("cortar apaga só as mensagens a partir do instante, e a conversa fica", async () => {
    m.conv.findFirst.mockResolvedValue({ id: "c1" });
    expect((await del("surface=estudos&scopeId=t1&desde=5000")).status).toBe(200);
    expect(m.msg.deleteMany).toHaveBeenCalledWith({ where: { conversationId: "c1", at: { gte: new Date(5000) } } });
    expect(m.conv.deleteMany).not.toHaveBeenCalled();
    m.msg.deleteMany.mockClear();
    expect((await del("surface=estudos&scopeId=t1&desde=abc")).status).toBe(400);
    expect(m.msg.deleteMany).not.toHaveBeenCalled();
  });
  it("guardar escreve o título e o elo da sub-conversa; id estranho é recusado", async () => {
    m.conv.findFirst.mockResolvedValue({ id: "c1" });
    expect((await put({ surface: "estudos", scopeId: "t1", titulo: " java ", parentId: "m", contexto: "fio" })).status).toBe(200);
    expect(m.conv.update).toHaveBeenCalledWith({ where: { id: "c1" }, data: { title: "java", parentScopeId: "m", contextoHerdado: "fio" } });
    expect((await put({ surface: "estudos", scopeId: { $ne: "" } })).status).toBe(400);
  });
});

describe("GET: a conversa diz de que estudo ela é (Virar estudo / etiqueta da sidebar)", () => {
  const E1 = "1".repeat(24), E2 = "2".repeat(24), E3 = "3".repeat(24);
  const linha = (scopeId: string, estudoId: string | null) => ({ scopeId, title: scopeId, parentScopeId: null, contextoHerdado: null, estudoId, createdAt: new Date(1), updatedAt: new Date(2) });
  it("flag ligada: estudoId e estudoTitulo, com UMA leitura dos estudos e UMA das participações (sem N+1)", async () => {
    process.env.ESTUDO_ARTEFATO = "1";
    m.conv.findMany.mockResolvedValue([linha("t1", E1), linha("t2", E2), linha("t3", E1), linha("t4", null), linha("t5", E3)]);
    m.est.findMany.mockResolvedValue([
      { id: E1, titulo: "Anatomia", ownerId: "u1" },
      { id: E2, titulo: "Cálculo", ownerId: "outra" },
      { id: E3, titulo: "Segredo", ownerId: "outra" },
    ]);
    m.mem.findMany.mockResolvedValue([{ estudoId: E2, papel: "leitor" }]);
    const r = await GET(new Request("http://x?surface=estudos"));
    const cs = (await r.json()).conversas;
    expect(cs.map((c: any) => [c.id, c.estudoId, c.estudoTitulo])).toEqual([
      ["t1", E1, "Anatomia"], ["t2", E2, "Cálculo"], ["t3", E1, "Anatomia"], ["t4", undefined, undefined],
      // o estudo de que a pessoa saiu (sem papel): nem o id nem o nome
      ["t5", undefined, undefined],
    ]);
    expect(m.est.findMany).toHaveBeenCalledTimes(1);
    expect(m.est.findMany.mock.calls[0]![0].where.id.in.sort()).toEqual([E1, E2, E3]);
    expect(m.mem.findMany).toHaveBeenCalledTimes(1);
    expect(m.mem.findMany.mock.calls[0]![0].where).toMatchObject({ userId: "u1" });
  });
  it("flag ligada, nenhuma conversa com estudo: nem consulta os estudos", async () => {
    process.env.ESTUDO_ARTEFATO = "1";
    m.conv.findMany.mockResolvedValue([linha("t4", null)]);
    await GET(new Request("http://x?surface=estudos"));
    expect(m.est.findMany).not.toHaveBeenCalled();
  });
  it("flag desligada: a lista é a de sempre (sem estudoId) e os estudos não são lidos", async () => {
    m.conv.findMany.mockResolvedValue([linha("t1", E1)]);
    const r = await GET(new Request("http://x?surface=estudos"));
    expect((await r.json()).conversas).toEqual([{ id: "t1", titulo: "t1", criadaEm: 1, tocadaEm: 2 }]);
    expect(m.est.findMany).not.toHaveBeenCalled();
    expect(m.mem.findMany).not.toHaveBeenCalled();
  });
});
