import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
const m = vi.hoisted(() => ({ userId: "u1" as string | null, s: {} as Record<string, any>, c: {} as Record<string, any> }));
vi.mock("@/src/lib/ratelimit", () => ({ guard: async () => ({ ok: true }) }));
vi.mock("@/lib/agent/transcript", () => ({ resolveUserId: async () => m.userId }));
vi.mock("@/src/lib/prisma", () => ({ prisma: { user: { findMany: async () => [{ id: "p1", name: "Ana" }] } } }));
const retomar = vi.hoisted(() => vi.fn(async () => false));
vi.mock("@/lib/estudo/gerador/licao", () => ({ retomarSeParada: retomar }));
vi.mock("@/lib/estudo/server", () => ({ prismaDb: async () => ({ user: { findUnique: async (a: any) => (a?.where?.id === m.userId ? (m as any).usuario ?? null : null) } }), ...Object.fromEntries(["papelNoEstudo","criarEstudo","listarEstudos","lerEstudo","salvarArvore","criarArquivo","moverArquivo","renomearArquivo","apagarArquivo","apagarEstudo","ligarConversa","renomearEstudo"].map((k) => [k, (...a: any[]) => m.s[k](...a)])) }));
vi.mock("@/lib/estudo/revisaoServer", () => ({ estadoDoEstudo: (...a: any[]) => m.s.estadoDoEstudo(...a) }));
vi.mock("@/lib/mercado/flags", () => ({ mercadoCompleto: () => true }));
vi.mock("@/lib/estudo/convites", () => Object.fromEntries(["criarConviteEstudo","responderConviteEstudo","removerMembro","conviteDoUsuario"].map((k) => [k, (...a: any[]) => m.c[k](...a)])));
beforeEach(() => { m.userId = "u1"; m.s = {}; m.c = {}; process.env.ESTUDO_ARTEFATO = "1"; });
afterEach(() => { delete process.env.ESTUDO_ARTEFATO; delete process.env.ESTUDO_CURSO; });
const req = (method: string, body?: unknown, qs = "") => new Request("http://x/api/estudo" + qs, { method, body: body === undefined ? undefined : JSON.stringify(body) });
const ctx = { params: { id: "e1" } };

import { DELETE, GET, PUT } from "./route";

describe("/api/estudo/[id]", () => {
  it("flag off: 404 em tudo", async () => {
    delete process.env.ESTUDO_ARTEFATO;
    for (const r of [await GET(req("GET"), ctx), await PUT(req("PUT", { arvore: [], rev: 0 }), ctx), await DELETE(req("DELETE"), ctx)]) expect(r.status).toBe(404);
  });
  it("sem sessão: 401", async () => {
    m.userId = null;
    expect((await GET(req("GET"), ctx)).status).toBe(401);
    expect((await PUT(req("PUT", { arvore: [], rev: 0 }), ctx)).status).toBe(401);
    expect((await DELETE(req("DELETE"), ctx)).status).toBe(401);
  });
  it("GET: estranho = 404; membro recebe { estudo, arquivos, papel }", async () => {
    m.s.lerEstudo = vi.fn(async () => null);
    expect((await GET(req("GET"), ctx)).status).toBe(404);
    m.s.lerEstudo = vi.fn(async () => ({ estudo: { id: "e1" }, arquivos: [], papel: "leitor" }));
    // "eu" = o id da sessão: a sala mostra o nome do autor só nos arquivos dos OUTROS
    expect(await (await GET(req("GET"), ctx)).json()).toEqual({ estudo: { id: "e1" }, arquivos: [], papel: "leitor", eu: "u1", feitas: [], resultados: {} });
  });
  it("GET: o sal do link de convite nunca sai na resposta (com ou sem ESTUDO_CURSO)", async () => {
    m.s.lerEstudo = vi.fn(async () => ({ estudo: { id: "e1", arvore: [], conviteSalt: "segredo-do-link" }, arquivos: [], papel: "leitor" }));
    expect(JSON.stringify(await (await GET(req("GET"), ctx)).json())).not.toContain("segredo-do-link");
    process.env.ESTUDO_CURSO = "1";
    m.s.estadoDoEstudo = vi.fn(async () => ({ academico: false, curso: null, estados: new Map() }));
    const d = await (await GET(req("GET"), ctx)).json();
    expect(d.estudo.id).toBe("e1");
    expect(JSON.stringify(d)).not.toContain("segredo-do-link");
  });
  it("GET: estudo gerado leva coletivo/dominio/geracao/mapa; estudo antigo sem as chaves (nem null)", async () => {
    const geracao = { estado: "gerando", total: 1, feitas: 0, falhas: 0, ordem: [], objetivos: {} };
    m.s.lerEstudo = vi.fn(async () => ({ estudo: { id: "e1", arvore: [], coletivo: true, dominio: "saude", geracao, mapa: { partes: [], tarefas: [] } }, arquivos: [], papel: "leitor" }));
    const d = await (await GET(req("GET"), ctx)).json();
    expect(d.estudo).toMatchObject({ coletivo: true, dominio: "saude", geracao, mapa: { partes: [], tarefas: [] } });
    m.s.lerEstudo = vi.fn(async () => ({ estudo: { id: "e1", arvore: [], coletivo: null, dominio: null, geracao: null, mapa: null }, arquivos: [], papel: "leitor" }));
    const v = await (await GET(req("GET"), ctx)).json();
    for (const k of ["coletivo", "dominio", "geracao", "mapa"]) expect(k in v.estudo).toBe(false);
  });
  it("GET: estudo gerado em geração pede a retomada (se parado); estudo comum não", async () => {
    retomar.mockClear();
    const geracao = { estado: "gerando", total: 2, feitas: 0, falhas: 0, ordem: ["l1", "l2"], objetivos: {}, tocadaEm: 1 };
    m.s.lerEstudo = vi.fn(async () => ({ estudo: { id: "e1", arvore: [], coletivo: true, geracao }, arquivos: [], papel: "leitor" }));
    await GET(req("GET"), ctx);
    await vi.waitFor(() => expect(retomar).toHaveBeenCalledWith(expect.anything(), "e1", geracao));
    retomar.mockClear();
    m.s.lerEstudo = vi.fn(async () => ({ estudo: { id: "e1", arvore: [] }, arquivos: [], papel: "leitor" }));
    await GET(req("GET"), ctx);
    await new Promise((r) => setTimeout(r, 10));
    expect(retomar).not.toHaveBeenCalled();
  });
  it("GET: resultados = até onde EU fui, o tempo e as respostas, só das lições que ainda existem", async () => {
    const arvore = [{ id: "m1", tipo: "modulo", titulo: "M", filhos: [{ id: "l1", tipo: "licao", titulo: "L1", filhos: [] }] }];
    const r = { vistos: 3, total: 8, seg: 61, resp: { ab: -1 } };
    m.s.lerEstudo = vi.fn(async () => ({ estudo: { id: "e1", arvore }, arquivos: [], papel: "leitor" }));
    (m as any).usuario = { progressoEstudos: { e1: { feitas: [], em: 1, licoes: { l1: r, apagada: r } }, e2: { feitas: [], em: 1, licoes: { l1: r } } } };
    const d = await (await GET(req("GET"), ctx)).json();
    (m as any).usuario = null;
    expect(d.resultados).toEqual({ l1: r });
  });
  it("GET: feitas = as lições que EU fiz neste estudo e que ainda existem (#926)", async () => {
    const arvore = [{ id: "m1", tipo: "modulo", titulo: "M", filhos: [{ id: "l1", tipo: "licao", titulo: "L1", filhos: [] }, { id: "l2", tipo: "licao", titulo: "L2", filhos: [] }] }];
    m.s.lerEstudo = vi.fn(async () => ({ estudo: { id: "e1", arvore }, arquivos: [], papel: "leitor" }));
    (m as any).usuario = { progressoEstudos: { e1: { feitas: ["l2", "apagada"], em: 1 }, e2: { feitas: ["l1"], em: 1 } } };
    const d = await (await GET(req("GET"), ctx)).json();
    (m as any).usuario = null;
    expect(d.feitas).toEqual(["l2"]);
  });
  describe("GET com ESTUDO_CURSO", () => {
    const arvore = [{ id: "m1", tipo: "modulo", titulo: "M", filhos: [{ id: "l1", tipo: "licao", titulo: "A", filhos: [] }, { id: "l2", tipo: "licao", titulo: "B", filhos: [] }] }];
    beforeEach(() => {
      m.s.lerEstudo = vi.fn(async () => ({ estudo: { id: "e1", arvore }, arquivos: [], papel: "dono" }));
      m.s.estadoDoEstudo = vi.fn(async () => ({
        estados: new Map([["l1", { revisao: "ajustar", problemas: [{ texto: "x" }] }]]), academico: true, pronto: { ok: false }, curso: { slug: "s", versao: 1, status: "publicado" },
      }));
    });
    it("flag ligada: a árvore ganha revisao/problemas derivados, e o corpo academico e curso", async () => {
      process.env.ESTUDO_CURSO = "1";
      const j = await (await GET(req("GET"), ctx)).json();
      const [l1, l2] = j.estudo.arvore[0].filhos;
      expect(l1).toMatchObject({ id: "l1", revisao: "ajustar", problemas: [{ texto: "x" }] });
      expect(l2.revisao).toBe("pendente");
      expect(j.academico).toBe(true);
      expect(j.curso).toEqual({ slug: "s", versao: 1, status: "publicado" });
    });
    it("flag desligada: sem revisao, academico nem curso", async () => {
      const j = await (await GET(req("GET"), ctx)).json();
      expect(j.estudo.arvore[0].filhos[0].revisao).toBeUndefined();
      expect(j).not.toHaveProperty("academico");
      expect(j).not.toHaveProperty("curso");
      expect(m.s.estadoDoEstudo).not.toHaveBeenCalled();
    });
  });
  it("PUT: ok devolve rev; conflito = 409 com atual; leitor = 403; estranho = 404; invalida = 400", async () => {
    m.s.salvarArvore = vi.fn(async () => ({ ok: true, rev: 3 }));
    expect(await (await PUT(req("PUT", { arvore: [], rev: 2 }), ctx)).json()).toEqual({ ok: true, rev: 3 });
    expect(m.s.salvarArvore.mock.calls[0].slice(2)).toEqual(["u1", { arvore: [], rev: 2 }]);
    m.s.salvarArvore = vi.fn(async () => ({ ok: false, motivo: "conflito", atual: { arvore: [1], rev: 5 } }));
    const c = await PUT(req("PUT", { arvore: [], rev: 2 }), ctx);
    expect(c.status).toBe(409);
    expect(await c.json()).toMatchObject({ atual: { arvore: [1], rev: 5 } });
    for (const [motivo, st] of [["sem_permissao", 403], ["nao_existe", 404], ["invalida", 400]] as const) {
      m.s.salvarArvore = vi.fn(async () => ({ ok: false, motivo }));
      expect((await PUT(req("PUT", { arvore: [], rev: 2 }), ctx)).status).toBe(st);
    }
  });
  it("PUT: rev não inteiro = 400 e o repositório não é chamado", async () => {
    m.s.salvarArvore = vi.fn();
    for (const rev of ["1", 1.5, null, undefined]) expect((await PUT(req("PUT", { arvore: [], rev }), ctx)).status).toBe(400);
    expect(m.s.salvarArvore).not.toHaveBeenCalled();
  });
  it("DELETE: dono ok; editor 403; estranho 404", async () => {
    m.s.apagarEstudo = vi.fn(async () => ({ ok: true }));
    expect((await DELETE(req("DELETE"), ctx)).status).toBe(200);
    m.s.apagarEstudo = vi.fn(async () => ({ ok: false, motivo: "sem_permissao" }));
    expect((await DELETE(req("DELETE"), ctx)).status).toBe(403);
    m.s.apagarEstudo = vi.fn(async () => ({ ok: false, motivo: "nao_existe" }));
    expect((await DELETE(req("DELETE"), ctx)).status).toBe(404);
  });
  describe("PUT { conversa }: liga a MINHA conversa a uma lição", () => {
    const conversa = { scopeId: "t1abc", noId: "l1" };
    it("ok: chama ligarConversa com o userId da sessão (nunca do corpo)", async () => {
      m.s.ligarConversa = vi.fn(async () => ({ ok: true }));
      m.s.salvarArvore = vi.fn();
      const r = await PUT(req("PUT", { conversa, userId: "outro" }), ctx);
      expect(await r.json()).toEqual({ ok: true });
      expect(m.s.ligarConversa.mock.calls[0].slice(1, 5)).toEqual(["e1", "u1", "t1abc", "l1"]);
      expect(m.s.salvarArvore).not.toHaveBeenCalled();
    });
    it("leitor = 403; estranho = 404; nó que não existe = 400", async () => {
      for (const [motivo, st] of [["sem_permissao", 403], ["nao_existe", 404], ["no_invalido", 400]] as const) {
        m.s.ligarConversa = vi.fn(async () => ({ ok: false, motivo }));
        expect((await PUT(req("PUT", { conversa }), ctx)).status).toBe(st);
      }
    });
    it("corpo ruim = 400 sem chamar o repositório: junto com arvore/rev, scopeId > 200 ou com espaço, noId vazio", async () => {
      m.s.ligarConversa = vi.fn(); m.s.salvarArvore = vi.fn();
      for (const body of [
        { conversa, arvore: [], rev: 1 },
        { conversa: { scopeId: "x".repeat(201), noId: "l1" } },
        { conversa: { scopeId: "com espaço", noId: "l1" } },
        { conversa: { scopeId: "t1", noId: "" } },
        { conversa: { scopeId: "t1" } },
        { conversa: "t1" },
      ]) expect((await PUT(req("PUT", body), ctx)).status).toBe(400);
      expect(m.s.ligarConversa).not.toHaveBeenCalled();
      expect(m.s.salvarArvore).not.toHaveBeenCalled();
    });
  });
  describe("PUT { titulo } — renomear o estudo", () => {
    it("dono/editor: chama renomearEstudo com o userId da sessão e devolve o título", async () => {
      m.s.renomearEstudo = vi.fn(async () => ({ ok: true, titulo: "Anatomia" }));
      m.s.salvarArvore = vi.fn();
      const r = await PUT(req("PUT", { titulo: " Anatomia ", userId: "x" }), ctx);
      expect(await r.json()).toEqual({ ok: true, titulo: "Anatomia" });
      expect(m.s.renomearEstudo.mock.calls[0].slice(1)).toEqual(["e1", "u1", " Anatomia "]);
      expect(m.s.salvarArvore).not.toHaveBeenCalled();
    });
    it("leitor = 403; estranho = 404; vazio/longo/junto com arvore = 400", async () => {
      m.s.renomearEstudo = vi.fn(async () => ({ ok: false, motivo: "sem_permissao" }));
      expect((await PUT(req("PUT", { titulo: "X" }), ctx)).status).toBe(403);
      m.s.renomearEstudo = vi.fn(async () => ({ ok: false, motivo: "nao_existe" }));
      expect((await PUT(req("PUT", { titulo: "X" }), ctx)).status).toBe(404);
      m.s.renomearEstudo = vi.fn(async () => ({ ok: true, titulo: "X" }));
      for (const b of [{ titulo: "" }, { titulo: "   " }, { titulo: "x".repeat(121) }, { titulo: 3 }, { titulo: "X", arvore: [], rev: 0 }, { titulo: "X", conversa: { scopeId: "s", noId: "l1" } }]) {
        expect((await PUT(req("PUT", b), ctx)).status).toBe(400);
      }
      expect(m.s.renomearEstudo).not.toHaveBeenCalled();
    });
    it("flag off = 404", async () => {
      delete process.env.ESTUDO_ARTEFATO;
      expect((await PUT(req("PUT", { titulo: "X" }), ctx)).status).toBe(404);
    });
  });
});
