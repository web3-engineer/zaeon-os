/** P3 · /api/studio/forja/prova: corrige no servidor, só a sessão decide quem é, sem gabarito na resposta. */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const m = vi.hoisted(() => ({ uid: "a".repeat(24) as string | null, linhas: [] as any[], autor: null as any, estudo: null as any, estudoArgs: [] as any[] }));
vi.mock("@/lib/mercado/provaAutor", () => ({ licoesDoCursoComprado: async () => m.autor }));
vi.mock("@/lib/mercado/cursoEstudo", async (orig) => ({ ...(await orig<object>()), licoesDoCursoEstudoComprado: async (...a: any[]) => { m.estudoArgs.push(a); return m.estudo; } }));
vi.mock("@/lib/studio/auth", () => ({ studioUid: async () => m.uid }));
vi.mock("@/src/lib/ratelimit", () => ({ guard: async () => ({ ok: true }) }));
vi.mock("@/lib/aura/ledger", () => ({ grantAura: async () => ({ ok: true }) }));
vi.mock("@/lib/solana/hooks", () => ({ onCourseCompleted: () => {} }));
vi.mock("@/src/lib/prisma", () => ({
  prisma: {
    questProva: {
      count: async ({ where }: any) => m.linhas.filter((l) => l.userId === where.userId && l.noId === where.noId).length,
      create: async ({ data }: any) => { m.linhas.push(data); return data; },
      findMany: async ({ where }: any) => m.linhas.filter((l) => l.userId === where.userId && l.cursoId === where.cursoId && l.aprovado === where.aprovado),
    },
  },
}));

import { GET, POST } from "./route";
import cru from "@/lib/forja/cursos/solana-basico.json";

const post = (b: unknown) => POST(new Request("http://x", { method: "POST", body: JSON.stringify(b), headers: { "content-type": "application/json" } }));
const get = (q: string) => GET(new Request(`http://x/api/studio/forja/prova${q}`));
/** as respostas certas do módulo 0, tiradas do JSON do curso (o teste pode ver o gabarito; o cliente não) */
const certas = () => (cru as any).modulos[0].prova.map((p: any, i: number) => (p.kind === "q-choice"
  ? { i, opcao: p.block.options.findIndex((o: any) => o.isCorrect) }
  : { i, texto: p.block.accepted[0] }));

beforeEach(() => { vi.stubEnv("QUEST_PROVA", "1"); m.uid = "a".repeat(24); m.linhas = []; });
afterEach(() => vi.unstubAllEnvs());

describe("POST /api/studio/forja/prova", () => {
  it("flag desligada → 404; anônimo → 401", async () => {
    vi.stubEnv("QUEST_PROVA", "0");
    expect((await post({ cursoId: "solana-basico", noId: "mod:0", respostas: [] })).status).toBe(404);
    vi.stubEnv("QUEST_PROVA", "1"); m.uid = null;
    expect((await post({ cursoId: "solana-basico", noId: "mod:0", respostas: [] })).status).toBe(401);
  });
  it("curso que não é trilha, ou módulo inexistente → 404", async () => {
    expect((await post({ cursoId: "quiz", noId: "mod:0", respostas: [] })).status).toBe(404);
    expect((await post({ cursoId: "solana-basico", noId: "mod:99", respostas: [] })).status).toBe(404);
  });
  it("tudo certo → aprovado; o corpo não decide quem é (userId só da sessão)", async () => {
    const r = await post({ cursoId: "solana-basico", noId: "mod:0", respostas: certas(), userId: "b".repeat(24) });
    const j = await r.json();
    expect(j.resultado).toMatchObject({ aprovado: true, acertos: 5, total: 5 });
    expect(j.aprovados).toEqual(["mod:0"]);
    expect(m.linhas[0].userId).toBe("a".repeat(24));
  });
  it("errado → reprovado, e a resposta não traz o gabarito", async () => {
    const texto = await (await post({ cursoId: "solana-basico", noId: "mod:0", respostas: [] })).text();
    const j = JSON.parse(texto);
    expect(j.resultado.aprovado).toBe(false);
    for (const k of ['"correta"', '"aceitas"', '"isCorrect"', '"accepted"']) expect(texto).not.toContain(k);
  });
  it("6ª tentativa → 429 com a mensagem pra pessoa", async () => {
    for (let i = 0; i < 5; i++) await post({ cursoId: "solana-basico", noId: "mod:0", respostas: [] });
    const r = await post({ cursoId: "solana-basico", noId: "mod:0", respostas: certas() });
    expect(r.status).toBe(429);
    expect((await r.json()).error).toBe("Você já tentou 5 vezes hoje. Revise o estudo e volte amanhã.");
  });
});

describe("GET /api/studio/forja/prova", () => {
  it("os módulos aprovados, o total e se completou", async () => {
    await post({ cursoId: "solana-basico", noId: "mod:0", respostas: certas() });
    expect(await (await get("?cursoId=solana-basico")).json()).toEqual({ aprovados: ["mod:0"], total: 10, completo: false });
  });
});

describe("curso de AUTOR comprado (marketplace na devnet)", () => {
  const MOD = { estudo: "e", prova: [{ tipo: "escolha", enunciado: "?", opcoes: [{ texto: "a", correta: true }, { texto: "b", correta: false }, { texto: "c", correta: false }] }] };
  const ligar = () => { vi.stubEnv("MARKETPLACE_DEVNET", "1"); vi.stubEnv("PUBLICAR_VERIFICADO", "1"); vi.stubEnv("MENSAGENS", "1"); };
  it("comprado → corrigido no servidor e conta como trilha (autor:<id>)", async () => {
    ligar();
    m.autor = { ok: true, cursoId: "autor:x", titulo: "Contas", licoesPorNo: { "mod:0": MOD, "mod:1": MOD } };
    const r = await post({ cursoId: "autor:x", noId: "mod:0", respostas: [{ i: 0, opcao: 0 }] });
    expect(r.status).toBe(200);
    expect((await r.json()).resultado.aprovado).toBe(true);
    expect(m.linhas[0]).toMatchObject({ cursoId: "autor:x", noId: "mod:0" });
  });
  it("não comprado → 403; o autor → 403; não existe → 404; marketplace desligado → 404", async () => {
    ligar();
    m.autor = { ok: false, code: "nao_comprado" };
    expect((await post({ cursoId: "autor:x", noId: "mod:0", respostas: [] })).status).toBe(403);
    m.autor = { ok: false, code: "autor" };
    expect((await post({ cursoId: "autor:x", noId: "mod:0", respostas: [] })).status).toBe(403);
    m.autor = { ok: false, code: "nao_existe" };
    expect((await post({ cursoId: "autor:x", noId: "mod:0", respostas: [] })).status).toBe(404);
    vi.stubEnv("MARKETPLACE_DEVNET", "0");
    m.autor = { ok: true, cursoId: "autor:x", titulo: "Contas", licoesPorNo: { "mod:0": MOD } };
    expect((await post({ cursoId: "autor:x", noId: "mod:0", respostas: [] })).status).toBe(404);
  });
});

describe("curso do ESTUDO comprado (estudo:<id>)", () => {
  const Q = { tipo: "escolha", enunciado: "?", opcoes: [{ texto: "a", correta: true, explicacao: "por isso" }, { texto: "b", correta: false }, { texto: "c", correta: false }] };
  const LIC = { estudo: "e", prova: [Q, Q, Q, Q, Q] };
  const ID = `estudo:${"c".repeat(24)}`;
  const ligar = () => { for (const k of ["MARKETPLACE_DEVNET", "PUBLICAR_VERIFICADO", "MENSAGENS", "ESTUDO_ARTEFATO", "ESTUDO_CURSO"]) vi.stubEnv(k, "1"); };
  const certas = [0, 1, 2, 3, 4].map((i) => ({ i, opcao: 0 }));
  beforeEach(() => { m.estudoArgs = []; m.estudo = { ok: true, cursoId: ID, titulo: "Curso: Física", licoesPorNo: { l1: LIC, l2: LIC } }; });

  it("comprou → corrige no servidor (userId da sessão), grava em estudo:<id> e não devolve o gabarito", async () => {
    ligar();
    const r = await post({ cursoId: ID, noId: "l1", respostas: certas, userId: "b".repeat(24) });
    expect(r.status).toBe(200);
    const t = await r.text();
    const j = JSON.parse(t);
    expect(j.resultado).toMatchObject({ aprovado: true, acertos: 5, total: 5 });
    expect(j.aprovados).toEqual(["l1"]);
    expect(j.completou).toBe(false);
    expect(m.estudoArgs[0].slice(1)).toEqual(["a".repeat(24), ID]);
    expect(m.linhas[0]).toMatchObject({ userId: "a".repeat(24), cursoId: ID, noId: "l1" });
    for (const k of ['"correta"', '"isCorrect"', '"aceitas"']) expect(t).not.toContain(k);
    const errado = await (await post({ cursoId: ID, noId: "l2", respostas: [] })).json();
    expect(errado.resultado).toMatchObject({ aprovado: false, porQuestao: [] });
    expect(await (await get(`?cursoId=${ID}`)).json()).toEqual({ aprovados: ["l1"], total: 2, completo: false });
  });
  it("não comprou → 403; o dono → 403 (mensagens iguais às do autor); não existe / lição inexistente → 404", async () => {
    ligar();
    m.estudo = { ok: false, code: "nao_comprado" };
    let r = await post({ cursoId: ID, noId: "l1", respostas: certas });
    expect(r.status).toBe(403);
    expect((await r.json()).error).toBe("Compre o curso para fazer a prova.");
    expect((await get(`?cursoId=${ID}`)).status).toBe(403);
    m.estudo = { ok: false, code: "autor" };
    r = await post({ cursoId: ID, noId: "l1", respostas: certas });
    expect(r.status).toBe(403);
    expect((await r.json()).error).toBe("O autor não faz a prova do próprio curso.");
    m.estudo = { ok: false, code: "nao_existe" };
    expect((await post({ cursoId: ID, noId: "l1", respostas: certas })).status).toBe(404);
    m.estudo = { ok: true, cursoId: ID, titulo: "Curso: Física", licoesPorNo: { l1: LIC } };
    expect((await post({ cursoId: ID, noId: "l9", respostas: certas })).status).toBe(404);
    expect(m.linhas).toHaveLength(0);
  });
  it("flag do curso do estudo desligada → 404 sem nem procurar o curso", async () => {
    ligar(); vi.stubEnv("ESTUDO_CURSO", "0");
    expect((await post({ cursoId: ID, noId: "l1", respostas: certas })).status).toBe(404);
    expect(m.estudoArgs).toHaveLength(0);
  });
});
