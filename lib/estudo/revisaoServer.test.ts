import { describe, it, expect, vi } from "vitest";
import { revisarEstudo, estadoDoEstudo, apontadosDoEstudo, type RevisaoDb } from "./revisaoServer";

const choice = (i: number) => ({ kind: "q-choice", block: { text: `P${i}?`, options: [{ text: "a", isCorrect: true }, { text: "b", isCorrect: false }, { text: "c", isCorrect: false }] } });
const aprovada = () => ({ veredito: "aprovada", problemas: [], prova: [1, 2, 3, 4, 5].map(choice) });
const ajustar = () => ({ veredito: "ajustar", problemas: [{ texto: "faltou explicar X" }] });
const arvore = [{ id: "m1", tipo: "modulo", titulo: "M", filhos: [
  { id: "l1", tipo: "licao", titulo: "Lição 1", filhos: [] },
  { id: "l2", tipo: "licao", titulo: "Lição 2", filhos: [] },
  { id: "l3", tipo: "licao", titulo: "Vazia", filhos: [] },
] }];
const arq = (id: string, noId: string, o: Record<string, unknown> = {}) => ({
  id, estudoId: "e1", noId, nome: `${id}.md`, tipo: "texto", conteudo: `texto ${id}`, lang: null, ref: null,
  origem: "chat", autorId: "dono", conversaId: null, chave: id, createdAt: new Date(0), ...o,
});

function fake(o: { estudo?: Record<string, unknown>; arquivos?: any[]; membros?: Record<string, string>; revisoes?: any[]; usos?: number; curso?: any; artefatos?: any[]; trabalhos?: any[] } = {}) {
  const estudo: any = { id: "e1", ownerId: "dono", titulo: "Estudo", arvore, rev: 1, status: "rascunho", academico: false, createdAt: new Date(0), updatedAt: new Date(0), ...o.estudo };
  const revisoes: any[] = [...(o.revisoes ?? [])];
  const usos: { id: string; userId: string; createdAt: Date }[] = Array.from({ length: o.usos ?? 0 }, (_, i) => ({ id: `u${i}`, userId: "dono", createdAt: new Date() }));
  let seq = 0;
  const db: any = {
    estudo: { findUnique: async () => estudo, update: vi.fn(async ({ data }: any) => { Object.assign(estudo, data); }) },
    estudoMembro: { findUnique: async ({ where }: any) => (o.membros?.[where.estudoId_userId.userId] ? { papel: o.membros[where.estudoId_userId.userId] } : null) },
    estudoArquivo: { findMany: async () => o.arquivos ?? [arq("a1", "l1"), arq("a2", "l2")] },
    studioArtifact: {
      findUnique: vi.fn(async ({ where }: any) => (o.artefatos ?? []).find((a) => a.id === where.id) ?? null),
      findMany: vi.fn(async ({ where }: any) => (o.artefatos ?? []).filter((a) => where.id.in.includes(a.id))),
    },
    researchWork: {
      findUnique: vi.fn(async ({ where }: any) => (o.trabalhos ?? []).find((a) => a.id === where.id) ?? null),
      findMany: vi.fn(async ({ where }: any) => (o.trabalhos ?? []).filter((a) => where.id.in.includes(a.id))),
    },
    estudoRevisao: {
      findMany: async () => revisoes,
      upsert: vi.fn(async ({ where, create, update }: any) => {
        const { estudoId, noId } = where.estudoId_noId;
        const i = revisoes.findIndex((r) => r.estudoId === estudoId && r.noId === noId);
        if (i >= 0) revisoes[i] = { ...revisoes[i], ...update }; else revisoes.push(create);
      }),
    },
    estudoRevisaoUso: {
      count: async () => usos.length,
      create: vi.fn(async ({ data }: any) => { const r = { id: `n${seq++}`, userId: data.userId, createdAt: new Date() }; usos.push(r); return r; }),
      delete: vi.fn(async ({ where }: any) => { const i = usos.findIndex((u) => u.id === where.id); if (i >= 0) usos.splice(i, 1); }),
    },
    cursoEstudo: { findUnique: async () => o.curso ?? null },
  };
  return { db: db as RevisaoDb, estudo, revisoes, usos };
}
const gen = (...rs: unknown[]) => { const f = vi.fn(async () => { const r = rs.shift(); if (r instanceof Error) throw r; return r as never; }); return f as unknown as typeof f & import("@/lib/publicacao/exame").Gen; };
const noMapa = (r: any, id: string) => r.licoes.find((l: any) => l.noId === id);

describe("revisarEstudo", () => {
  it("só o dono revisa (editor 403, estranho 404)", async () => {
    const { db } = fake({ membros: { ed: "editor" } });
    const g = gen(aprovada());
    expect(await revisarEstudo(db, "e1", "ed", { academico: false }, { gen: g })).toEqual({ ok: false, motivo: "sem_permissao" });
    expect(await revisarEstudo(db, "e1", "estranho", { academico: false }, { gen: g })).toEqual({ ok: false, motivo: "nao_existe" });
    expect(g).not.toHaveBeenCalled();
  });

  it("revisa só lições com arquivo, grava por upsert e atualiza o status", async () => {
    const { db, revisoes, estudo } = fake();
    const g = gen(aprovada(), aprovada());
    const r: any = await revisarEstudo(db, "e1", "dono", { academico: false }, { gen: g });
    expect(r.ok).toBe(true);
    expect(g).toHaveBeenCalledTimes(2);
    expect(r.licoes.map((l: any) => [l.noId, l.revisao])).toEqual([["l1", "agentes"], ["l2", "agentes"]]);
    expect(revisoes).toHaveLength(2);
    expect(revisoes[0]).toMatchObject({ estudoId: "e1", noId: "l1", veredito: "aprovada" });
    expect(revisoes[0].hash).toMatch(/^[0-9a-f]{64}$/);
    expect(estudo.status).toBe("revisado");
  });

  it("lição sem mudança não chama o modelo de novo", async () => {
    const { db } = fake();
    await revisarEstudo(db, "e1", "dono", { academico: false }, { gen: gen(aprovada(), ajustar()) });
    const g2 = gen(aprovada());
    const r: any = await revisarEstudo(db, "e1", "dono", { academico: false }, { gen: g2 });
    expect(g2).not.toHaveBeenCalled();
    expect(r.licoes.map((l: any) => l.revisao)).toEqual(["agentes", "ajustar"]);
    // com noId, mesmo já revisada com hash igual, também não chama
    await revisarEstudo(db, "e1", "dono", { academico: false, noId: "l1" }, { gen: g2 });
    expect(g2).not.toHaveBeenCalled();
  });

  it("mudou o arquivo: a lição volta a ser revisada", async () => {
    const arquivos = [arq("a1", "l1"), arq("a2", "l2")];
    const { db } = fake({ arquivos });
    await revisarEstudo(db, "e1", "dono", { academico: false }, { gen: gen(aprovada(), aprovada()) });
    arquivos[0].conteudo = "editado";
    const g = gen(aprovada());
    await revisarEstudo(db, "e1", "dono", { academico: false }, { gen: g });
    expect(g).toHaveBeenCalledTimes(1);
  });

  it("veredito null não grava e marca falhou", async () => {
    const { db, revisoes, estudo } = fake();
    const r: any = await revisarEstudo(db, "e1", "dono", { academico: false }, { gen: gen(new Error("timeout"), aprovada()) });
    expect(noMapa(r, "l1")).toEqual({ noId: "l1", revisao: "pendente", falhou: true });
    expect(noMapa(r, "l2").revisao).toBe("agentes");
    expect(revisoes.map((x) => x.noId)).toEqual(["l2"]);
    expect(estudo.status).toBe("em_revisao");
  });

  it("noId sem arquivos: pendente, sem falhou, sem chamar o modelo", async () => {
    const { db } = fake();
    const g = gen();
    const r: any = await revisarEstudo(db, "e1", "dono", { academico: false, noId: "l3" }, { gen: g });
    expect(r.licoes).toEqual([{ noId: "l3", revisao: "pendente" }]);
    expect(g).not.toHaveBeenCalled();
  });

  it("noId revisa só essa lição", async () => {
    const { db } = fake();
    const g = gen(aprovada());
    const r: any = await revisarEstudo(db, "e1", "dono", { academico: false, noId: "l2" }, { gen: g });
    expect(g).toHaveBeenCalledTimes(1);
    expect(r.licoes.map((l: any) => l.noId)).toEqual(["l2"]);
  });

  it("sem noId revisa no máximo 5 lições por pedido (as outras ficam pendentes)", async () => {
    const licoes = Array.from({ length: 7 }, (_, i) => ({ id: `l${i + 1}`, tipo: "licao", titulo: `L${i + 1}`, filhos: [] }));
    const { db } = fake({ estudo: { arvore: [{ id: "m1", tipo: "modulo", titulo: "M", filhos: licoes }] }, arquivos: licoes.map((l, i) => arq(`a${i + 1}`, l.id)) });
    const g = gen(...Array.from({ length: 7 }, aprovada));
    const r: any = await revisarEstudo(db, "e1", "dono", { academico: false }, { gen: g });
    expect(g).toHaveBeenCalledTimes(5);
    expect(r.licoes.filter((l: any) => l.revisao === "agentes")).toHaveLength(5);
    expect(noMapa(r, "l6")).toEqual({ noId: "l6", revisao: "pendente" });
    expect(r.limite).toBeUndefined();
  });

  it("o 41º uso no dia para com limite", async () => {
    const { db, usos, estudo } = fake({ usos: 39 });
    const g = gen(aprovada(), aprovada());
    const r: any = await revisarEstudo(db, "e1", "dono", { academico: false }, { gen: g });
    expect(g).toHaveBeenCalledTimes(1); // 40º passa
    expect(r.limite).toBe(true);
    expect(noMapa(r, "l1").revisao).toBe("agentes");
    expect(noMapa(r, "l2")).toEqual({ noId: "l2", revisao: "pendente" });
    expect(usos).toHaveLength(40);
    expect(estudo.status).toBe("em_revisao");
  });

  it("corrida: recount acima de 40 apaga a própria linha e para", async () => {
    const { db, usos } = fake({ usos: 39 });
    let n = 0;
    (db as any).estudoRevisaoUso.count = async () => (n++ === 0 ? 39 : 41);
    const g = gen(aprovada());
    const r: any = await revisarEstudo(db, "e1", "dono", { academico: false }, { gen: g });
    expect(g).not.toHaveBeenCalled();
    expect(r.limite).toBe(true);
    expect((db as any).estudoRevisaoUso.delete).toHaveBeenCalledTimes(1);
    expect(usos).toHaveLength(39);
  });

  it("acadêmico pegajoso e forçado pelo TCC", async () => {
    const a = fake();
    await revisarEstudo(a.db, "e1", "dono", { academico: true }, { gen: gen(aprovada(), aprovada()) });
    expect(a.estudo.academico).toBe(true);
    expect(a.estudo.status).toBe("aguardando_professor");
    // false depois de true: ignorado
    const r: any = await revisarEstudo(a.db, "e1", "dono", { academico: false }, { gen: gen() });
    expect(a.estudo.academico).toBe(true);
    expect(r.ok).toBe(true);
    expect((await estadoDoEstudo(a.db, "e1", "dono"))?.academico).toBe(true);

    // documento da pesquisa de tipo TCC força true
    const b = fake({
      arquivos: [arq("a1", "l1", { tipo: "documento", ref: { research: "r1" } }), arq("a2", "l2")],
      trabalhos: [{ id: "r1", userId: "dono", title: "T", secoes: [{ id: "s", titulo: "x", corpo: "y" }], workType: "TCC" }],
    });
    await revisarEstudo(b.db, "e1", "dono", { academico: false }, { gen: gen(aprovada(), aprovada()) });
    expect(b.estudo.academico).toBe(true);
    expect(b.estudo.status).toBe("aguardando_professor");
  });

  it("curso publicado: o status do estudo não muda", async () => {
    const { db, estudo } = fake({ curso: { slug: "s", versao: 1, status: "publicado" }, estudo: { status: "publicado" } });
    await revisarEstudo(db, "e1", "dono", { academico: false }, { gen: gen(aprovada(), aprovada()) });
    expect(estudo.status).toBe("publicado");
  });
});

describe("apontados e estado", () => {
  it("só lê o artefato/trabalho de quem salvou o arquivo (ref forjado fica sem apontado)", async () => {
    const { db } = fake({
      artefatos: [{ id: "d1", ownerId: "dono", kind: "doc", title: "Doc", status: "ready", mime: null, storageRef: "r", meta: { a: 1 } }, { id: "d2", ownerId: "outro", kind: "doc", title: "X", status: "ready", mime: null, storageRef: "r", meta: {} }],
      trabalhos: [{ id: "r1", userId: "outro", title: "T", secoes: [], workType: null }],
    });
    const m = await apontadosDoEstudo(db, [
      arq("s1", "l1", { tipo: "documento", ref: { studio: "d1", kind: "doc" } }),
      arq("s2", "l1", { tipo: "documento", ref: { studio: "d2", kind: "doc" } }),
      arq("s3", "l1", { tipo: "documento", ref: { research: "r1" } }),
    ]);
    expect(m.get("s1")?.studio?.title).toBe("Doc");
    expect(m.has("s2")).toBe(false);
    expect(m.has("s3")).toBe(false);
  });

  it("N arquivos: uma leitura por coleção (findMany por id), mantendo a regra do dono", async () => {
    const { db } = fake({
      artefatos: [
        { id: "d1", ownerId: "dono", kind: "doc", title: "Doc 1", status: "ready", mime: null, storageRef: "r", meta: {} },
        { id: "d2", ownerId: "dono", kind: "doc", title: "Doc 2", status: "ready", mime: null, storageRef: "r", meta: {} },
        { id: "d3", ownerId: "outro", kind: "doc", title: "Doc 3", status: "ready", mime: null, storageRef: "r", meta: {} },
      ],
      trabalhos: [
        { id: "r1", userId: "dono", title: "T1", secoes: [], workType: "TCC" },
        { id: "r2", userId: "outro", title: "T2", secoes: [], workType: null },
      ],
    });
    const m = await apontadosDoEstudo(db, [
      arq("s1", "l1", { tipo: "documento", ref: { studio: "d1", kind: "doc" } }),
      arq("s2", "l1", { tipo: "documento", ref: { studio: "d2", kind: "doc" } }),
      arq("s3", "l1", { tipo: "documento", ref: { studio: "d3", kind: "doc" } }),
      arq("s4", "l2", { tipo: "documento", ref: { studio: "d1", kind: "doc" }, autorId: "outro" }), // o ref de outro autor não lê o d1
      arq("p1", "l1", { tipo: "documento", ref: { research: "r1" } }),
      arq("p2", "l2", { tipo: "documento", ref: { research: "r2" } }),
      arq("t1", "l2"),
    ]);
    const d = db as any;
    expect(d.studioArtifact.findMany).toHaveBeenCalledTimes(1);
    expect(d.researchWork.findMany).toHaveBeenCalledTimes(1);
    expect(d.studioArtifact.findUnique).not.toHaveBeenCalled();
    expect(d.researchWork.findUnique).not.toHaveBeenCalled();
    expect(d.studioArtifact.findMany.mock.calls[0][0].where.id.in.sort()).toEqual(["d1", "d2", "d3"]);
    expect([...m.keys()].sort()).toEqual(["p1", "s1", "s2"]);
    expect(m.get("p1")?.research?.workType).toBe("TCC");
    // sem arquivo apontando: nenhuma leitura
    const { db: db2 } = fake();
    await apontadosDoEstudo(db2, [arq("t1", "l1")]);
    expect((db2 as any).studioArtifact.findMany).not.toHaveBeenCalled();
    expect((db2 as any).researchWork.findMany).not.toHaveBeenCalled();
  });

  it("trabalho comum da pesquisa (workType vazio) não deixa o estudo acadêmico", async () => {
    const a = fake({
      arquivos: [arq("a1", "l1", { tipo: "documento", ref: { research: "r1" } }), arq("a2", "l2")],
      trabalhos: [{ id: "r1", userId: "dono", title: "T", secoes: [{ id: "s", titulo: "x", corpo: "y" }], workType: "pesquisa" }],
    });
    await revisarEstudo(a.db, "e1", "dono", { academico: false }, { gen: gen(aprovada(), aprovada()) });
    expect(a.estudo.academico).toBe(false);
    expect(a.estudo.status).toBe("revisado");
    expect((await estadoDoEstudo(a.db, "e1", "dono"))?.academico).toBe(false);
  });

  it("estadoDoEstudo: leitor vê; estranho = null; devolve curso", async () => {
    const { db } = fake({ membros: { leitor: "leitor" }, curso: { slug: "s", versao: 2, status: "publicado" } });
    const r = await estadoDoEstudo(db, "e1", "leitor");
    expect(r?.curso).toEqual({ slug: "s", versao: 2, status: "publicado" });
    expect(r?.estados.get("l1")).toEqual({ revisao: "pendente" });
    expect(await estadoDoEstudo(db, "e1", "estranho")).toBeNull();
  });
});
