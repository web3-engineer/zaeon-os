import { describe, it, expect, vi } from "vitest";
import { publicarCurso, retirarCurso, slugDoCurso, type PublicarDb } from "./publicarCurso";
import { apontadosDoEstudo, type RevisaoDb } from "./revisaoServer";
import { hashDaLicao } from "./revisao";
import { apagarEstudo, type EstudoDb } from "./server";
import type { NoEstudo } from "./tipos";

const choice = (i: number) => ({ kind: "q-choice", block: { text: `P${i}?`, options: [{ text: "a", isCorrect: true }, { text: "b", isCorrect: false }, { text: "c", isCorrect: false }] } });
const prova = () => [1, 2, 3, 4, 5].map(choice);
const arvoreBase = (): NoEstudo[] => [
  { id: "m1", tipo: "modulo", titulo: "M1", filhos: [
    { id: "l1", tipo: "licao", titulo: "Lição 1", revisao: "ajustar", problemas: [{ texto: "velho" }], filhos: [
      { id: "p1", tipo: "pasta", titulo: "Pasta", revisao: "pendente", filhos: [] },
    ] },
    { id: "l2", tipo: "licao", titulo: "Lição 2", filhos: [] },
    { id: "l3", tipo: "licao", titulo: "Vazia", filhos: [] },
  ] },
  { id: "m2", tipo: "modulo", titulo: "M2 vazio", filhos: [{ id: "l9", tipo: "licao", titulo: "Sem nada", filhos: [] }] },
];
const arq = (id: string, noId: string, o: Record<string, unknown> = {}) => ({
  id, estudoId: "e1", noId, nome: `${id}.md`, tipo: "texto", conteudo: `texto ${id}`, lang: null, ref: null,
  origem: "chat", autorId: "dono", conversaId: null, chave: id, createdAt: new Date(0), ...o,
});
const E = { titulo: "Curso de Física", resumo: "Um resumo curto.", precoUsd: 9 };

type Opts = { arquivos?: any[]; membros?: Record<string, string>; artefatos?: any[]; trabalhos?: any[] | ((n: number) => any[]); academico?: boolean };
function fake(o: Opts = {}) {
  const log: string[] = [];
  const estudo: any = { id: "e1", ownerId: "dono", titulo: "Estudo", arvore: arvoreBase(), rev: 1, status: "revisado", academico: !!o.academico, createdAt: new Date(0), updatedAt: new Date(0) };
  const estudos = [estudo];
  const arquivos: any[] = o.arquivos ?? [arq("a1", "l1"), arq("a2", "p1", { tipo: "codigo", lang: "ts", conteudo: "const x = 1" }), arq("a3", "l2")];
  const revisoes: any[] = [];
  const cursos: any[] = [];
  const cArqs: any[] = [];
  let seq = 0, nTrab = 0;
  const db: any = {
    estudo: {
      findUnique: async ({ where }: any) => estudos.find((e) => e.id === where.id) ?? null,
      update: vi.fn(async ({ data }: any) => { Object.assign(estudo, data); }),
      delete: async () => { estudos.splice(0, 1); },
    },
    estudoMembro: {
      findUnique: async ({ where }: any) => (o.membros?.[where.estudoId_userId.userId] ? { papel: o.membros[where.estudoId_userId.userId] } : null),
      deleteMany: async () => undefined,
    },
    estudoArquivo: { findMany: async () => arquivos, deleteMany: async () => { arquivos.splice(0); } },
    conversation: { updateMany: async () => undefined },
    conviteEstudo: { deleteMany: async () => undefined },
    studioArtifact: { findMany: async ({ where }: any) => (o.artefatos ?? []).filter((a) => where.id.in.includes(a.id)) },
    researchWork: {
      // cada leitura dos apontados (estado, depois a cópia) é um findMany: o contador marca a leitura
      findMany: async ({ where }: any) => {
        const lista = typeof o.trabalhos === "function" ? o.trabalhos(nTrab++) : o.trabalhos ?? [];
        return lista.filter((a: any) => where.id.in.includes(a.id));
      },
    },
    estudoRevisao: {
      findMany: async () => revisoes,
      upsert: async () => undefined,
      deleteMany: vi.fn(async ({ where }: any) => { for (let i = revisoes.length - 1; i >= 0; i--) if (revisoes[i].estudoId === where.estudoId) revisoes.splice(i, 1); }),
    },
    estudoRevisaoUso: { count: async () => 0, create: async () => ({ id: "x" }), delete: async () => undefined },
    cursoEstudo: {
      // como o Prisma: devolve cópias (quem leu não vê a troca de versão de outra tentativa)
      findUnique: async ({ where }: any) => { const c = cursos.find((x) => x.estudoId === where.estudoId); return c ? { ...c } : null; },
      create: vi.fn(async ({ data }: any) => { const c = { id: `c${++seq}`, ...data }; cursos.push(c); log.push(`curso.create v${c.versao}`); return { ...c }; }),
      update: vi.fn(async ({ where, data }: any) => { const c = cursos.find((x) => x.id === where.id); Object.assign(c, data); log.push(`curso.update ${data.status}`); return c; }),
      updateMany: vi.fn(async ({ where, data }: any) => {
        let n = 0;
        for (const c of cursos) if (Object.entries(where).every(([k, v]) => c[k] === v)) { Object.assign(c, data); n++; }
        log.push(`curso.updateMany ${JSON.stringify(where)} → ${n}`);
        return { count: n };
      }),
      delete: vi.fn(async () => { throw new Error("não usar"); }),
      deleteMany: vi.fn(async ({ where }: any) => {
        for (let i = cursos.length - 1; i >= 0; i--) if (Object.entries(where).every(([k, v]) => cursos[i][k] === v)) cursos.splice(i, 1);
        log.push("curso.deleteMany");
      }),
    },
    cursoEstudoArquivo: {
      // o índice único (cursoId, versao, ordem), como no Mongo
      create: vi.fn(async ({ data }: any) => {
        if (cArqs.some((r) => r.cursoId === data.cursoId && r.versao === data.versao && r.ordem === data.ordem)) {
          log.push(`arq.create v${data.versao} P2002`);
          throw Object.assign(new Error("Unique constraint failed"), { code: "P2002" });
        }
        const r = { id: `f${++seq}`, ...data }; cArqs.push(r); log.push(`arq.create v${data.versao}`); return r;
      }),
      findFirst: async ({ where }: any) => [...cArqs].filter((r) => r.cursoId === where.cursoId).sort((a, b) => b.versao - a.versao)[0] ?? null,
      deleteMany: vi.fn(async ({ where }: any) => {
        const bate = (r: any) => (where.id?.in ? where.id.in.includes(r.id) : true)
          && (where.cursoId === undefined || r.cursoId === where.cursoId)
          && (where.versao === undefined || (typeof where.versao === "number" ? r.versao === where.versao : r.versao < where.versao.lt))
          && (where.id?.notIn ? !where.id.notIn.includes(r.id) : true);
        const antes = cArqs.length;
        for (let i = cArqs.length - 1; i >= 0; i--) if (bate(cArqs[i])) cArqs.splice(i, 1);
        log.push(`arq.deleteMany ${JSON.stringify(where.versao ?? null)}`);
        return { count: antes - cArqs.length };
      }),
    },
  };
  /** grava revisões aprovadas com o hash do conteúdo de AGORA */
  const aprovar = async (...ids: string[]) => {
    const aps = await apontadosDoEstudo(db as RevisaoDb, arquivos);
    const acha = (ns: NoEstudo[], id: string): NoEstudo | null => { for (const n of ns) { if (n.id === id) return n; const f = acha(n.filhos, id); if (f) return f; } return null; };
    for (const id of ids) revisoes.push({ estudoId: "e1", noId: id, hash: hashDaLicao(acha(estudo.arvore, id)!, arquivos, aps), veredito: "aprovada", problemas: [], prova: prova() });
    nTrab = 0;
  };
  return { db: db as PublicarDb, estudo, arquivos, revisoes, cursos, cArqs, log, aprovar };
}
const deps = (o: { falhaNa?: number } = {}) => {
  let n = 0;
  return {
    ler: vi.fn(async (id: string, ext: string) => Buffer.from(`${id}.${ext}`)),
    gravar: vi.fn(async (_id: string, _ext: string, _b: Buffer) => { n++; if (o.falhaNa && n === o.falhaNa) throw new Error("disco cheio"); }),
    slug: vi.fn((t: string) => `${t.toLowerCase().replace(/\W+/g, "-")}-abcd`),
  };
};

describe("publicarCurso", () => {
  it("publica só com tudo aprovado e congela só as lições aprovadas", async () => {
    const f = fake({ membros: { ed: "editor" } });
    const d = deps();
    expect(await publicarCurso(f.db, "e1", "ed", E, d)).toEqual({ ok: false, motivo: "sem_permissao" });
    expect(await publicarCurso(f.db, "e1", "estranho", E, d)).toEqual({ ok: false, motivo: "nao_existe" });
    expect(await publicarCurso(f.db, "e1", "dono", E, d)).toEqual({ ok: false, motivo: "pendentes" });
    await f.aprovar("l1");
    expect(await publicarCurso(f.db, "e1", "dono", E, d)).toEqual({ ok: false, motivo: "pendentes" });
    await f.aprovar("l2");
    const r = await publicarCurso(f.db, "e1", "dono", { ...E, titulo: "  Curso de Física  " }, d);
    expect(r).toEqual({ ok: true, slug: "curso-de-f-sica-abcd", versao: 1 });
    expect(f.cursos).toHaveLength(1);
    const c = f.cursos[0];
    expect(c).toMatchObject({ estudoId: "e1", autorId: "dono", titulo: "Curso de Física", resumo: "Um resumo curto.", precoUsd: 9, versao: 1, status: "publicado" });
    // só m1, só l1 (com a pasta) e l2; nada de revisao/problemas
    expect(c.arvore).toEqual([{ id: "m1", tipo: "modulo", titulo: "M1", filhos: [
      { id: "l1", tipo: "licao", titulo: "Lição 1", filhos: [{ id: "p1", tipo: "pasta", titulo: "Pasta", filhos: [] }] },
      { id: "l2", tipo: "licao", titulo: "Lição 2", filhos: [] },
    ] }]);
    expect(Object.keys(c.provas).sort()).toEqual(["l1", "l2"]);
    expect(c.provas.l1.prova).toHaveLength(5);
    expect(c.provas.l1.estudo).toContain("texto a1");
    expect(c.provas.l1.estudo).toContain("const x = 1");
    expect(c.provas.l2.estudo).toBe("texto a3");
    expect(f.cArqs.map((a) => [a.noId, a.nome, a.tipo, a.versao, a.cursoId])).toEqual([
      ["l1", "a1.md", "texto", 1, c.id], ["p1", "a2.md", "codigo", 1, c.id], ["l2", "a3.md", "texto", 1, c.id],
    ]);
    expect(f.cArqs.map((a) => a.ordem)).toEqual([0, 1, 2]);
    expect(f.cArqs[1]).toMatchObject({ lang: "ts", conteudo: "const x = 1", meta: null });
    expect(f.estudo.status).toBe("publicado");
  });

  it("estudo acadêmico não publica", async () => {
    const f = fake({ academico: true });
    await f.aprovar("l1", "l2");
    expect(await publicarCurso(f.db, "e1", "dono", E, deps())).toEqual({ ok: false, motivo: "academico" });
    expect(f.cursos).toHaveLength(0);
  });

  it("menos de 2 lições com arquivo = sem_licoes", async () => {
    const f = fake({ arquivos: [arq("a1", "l1")] });
    await f.aprovar("l1");
    expect(await publicarCurso(f.db, "e1", "dono", E, deps())).toEqual({ ok: false, motivo: "sem_licoes" });
  });

  it("arquivo apontado mudou depois da revisão = mudou (409)", async () => {
    const t0 = [{ id: "r1", userId: "dono", title: "Trabalho", secoes: [{ id: "s1", titulo: "Intro", corpo: "antes" }], workType: null }];
    const t1 = [{ ...t0[0], secoes: [{ id: "s1", titulo: "Intro", corpo: "depois" }] }];
    const arquivos = [arq("a1", "l1", { tipo: "texto", conteudo: null, ref: { research: "r1" } }), arq("a3", "l2")];
    // o dono editou o trabalho entre a conferência do estado e a cópia (a 2ª leitura já vê o novo)
    const f = fake({ arquivos, trabalhos: (n) => (n === 0 ? t0 : t1) });
    await f.aprovar("l1", "l2");
    expect(await publicarCurso(f.db, "e1", "dono", E, deps())).toEqual({ ok: false, motivo: "mudou" });
    expect(f.cursos).toHaveLength(0);
    expect(f.cArqs).toHaveLength(0);
    expect(f.estudo.status).toBe("revisado");
    // editado antes de tudo: a lição já volta a pendente
    const g = fake({ arquivos, trabalhos: () => t0 });
    await g.aprovar("l1", "l2");
    (g.db as any).researchWork.findMany = async () => t1;
    expect(await publicarCurso(g.db, "e1", "dono", E, deps())).toEqual({ ok: false, motivo: "pendentes" });
  });

  it("trabalho da pesquisa vira markdown no conteudo", async () => {
    const t = [{ id: "r1", userId: "dono", title: "T", secoes: [{ id: "s1", titulo: "Intro", corpo: "um" }, { id: "s2", titulo: "Fim", corpo: "dois" }], workType: null }];
    const f = fake({ arquivos: [arq("a1", "l1", { tipo: "texto", conteudo: null, ref: { research: "r1" } }), arq("a3", "l2")], trabalhos: () => t });
    await f.aprovar("l1", "l2");
    expect((await publicarCurso(f.db, "e1", "dono", E, deps())).ok).toBe(true);
    expect(f.cArqs[0]).toMatchObject({ conteudo: "## Intro\n\num\n\n## Fim\n\ndois", meta: null });
    expect(f.cursos[0].provas.l1.estudo).toContain("## Intro\n\num");
  });

  it("binário do Studio copiado pro id do curso, com beats", async () => {
    const artefatos = [
      { id: "img1", ownerId: "dono", kind: "imagem", title: "Figura", status: "ready", mime: "image/png", storageRef: "png", meta: { prompt: "x" } },
      { id: "aula1", ownerId: "dono", kind: "aula", title: "Aula", status: "ready", mime: null, storageRef: null,
        meta: { tempos: { b1: { audio: "mp3" }, b2: { audio: "wav" }, b3: {}, "../x": { audio: "mp3" } } } },
    ];
    const f = fake({ artefatos, arquivos: [
      arq("a1", "l1", { tipo: "imagem", conteudo: null, ref: { studio: "img1", kind: "imagem" } }),
      arq("a2", "l2", { tipo: "aula", conteudo: "slide 1\n---\nslide 2", ref: { studio: "aula1", kind: "aula" } }),
    ] });
    await f.aprovar("l1", "l2");
    const d = deps();
    expect((await publicarCurso(f.db, "e1", "dono", E, d)).ok).toBe(true);
    const cid = f.cursos[0].id;
    const [fi, fa] = f.cArqs;
    expect(d.ler.mock.calls).toEqual([["img1", "png"], ["aula1-b1", "mp3"], ["aula1-b2", "wav"]]);
    expect(d.gravar.mock.calls.map((c) => [c[0], c[1], String(c[2])])).toEqual([
      [`curso-${cid}-${fi.id}`, "png", "img1.png"],
      [`curso-${cid}-${fa.id}-b1`, "mp3", "aula1-b1.mp3"],
      [`curso-${cid}-${fa.id}-b2`, "wav", "aula1-b2.wav"],
    ]);
    expect(fi.meta).toEqual({ tipo: "studio", kind: "imagem", titulo: "Figura", status: "ready", temArquivo: true, meta: { prompt: "x" }, arquivo: { storageRef: "png", mime: "image/png" } });
    expect(fa.meta).toMatchObject({ tipo: "studio", kind: "aula", temArquivo: false, arquivo: { storageRef: null, mime: null } });
    // o ref do curso não aponta pro artefato do dono
    expect(JSON.stringify(f.cArqs.map((a) => a.ref))).not.toContain("img1");
    expect(f.cursos[0].provas.l2.estudo).toContain("slide 1");
  });

  it("o visual da lição vai para o curso com o lugar dele (o 3D continua ao lado da pergunta certa)", async () => {
    const ref = { kind: "anatomia", trecho: "a valva mitral separa", perguntas: ["O que ela impede?"] };
    const f = fake({ arquivos: [arq("a1", "l1", { tipo: "imagem", conteudo: "{}", ref }), arq("a2", "l2")] });
    await f.aprovar("l1", "l2");
    expect((await publicarCurso(f.db, "e1", "dono", E, deps())).ok).toBe(true);
    expect(f.cArqs[0].ref).toEqual(ref);
    expect(f.cArqs[1].ref).toBeNull();
  });

  it("beat sem arquivo é pulado: a aula vai sem aquela narração e o tempo dela sai do meta copiado", async () => {
    const artefatos = [
      { id: "aula1", ownerId: "dono", kind: "aula", title: "Aula", status: "ready", mime: null, storageRef: null,
        meta: { tempos: { b1: { audio: "mp3", ms: 10 }, b2: { audio: "wav", ms: 20 } }, outro: 1 } },
    ];
    const f = fake({ artefatos, arquivos: [arq("a1", "l1"), arq("a2", "l2", { tipo: "aula", conteudo: "slide", ref: { studio: "aula1", kind: "aula" } })] });
    await f.aprovar("l1", "l2");
    const d = deps();
    d.ler.mockImplementation(async (id: string, ext: string) => {
      if (id === "aula1-b1") throw Object.assign(new Error("ENOENT: no such file"), { code: "ENOENT" });
      return Buffer.from(`${id}.${ext}`);
    });
    expect((await publicarCurso(f.db, "e1", "dono", E, d)).ok).toBe(true);
    const fa = f.cArqs.find((x) => x.noId === "l2");
    expect(d.gravar.mock.calls.map((c) => c[0])).toEqual([`curso-${f.cursos[0].id}-${fa.id}-b2`]);
    expect(fa.meta.meta).toEqual({ tempos: { b2: { audio: "wav", ms: 20 } }, outro: 1 });
    // o apontado do dono não foi mexido
    expect(artefatos[0].meta.tempos).toHaveProperty("b1");
  });

  it("binário principal que sumiu: arquivo + nome, desfaz as linhas desta tentativa (1ª publicação e republicar)", async () => {
    const artefatos = [{ id: "img1", ownerId: "dono", kind: "imagem", title: "F", status: "ready", mime: "image/png", storageRef: "png", meta: {} }];
    const arquivos = [arq("a0", "l1"), arq("a1", "l1", { nome: "figura.png", tipo: "imagem", conteudo: null, ref: { studio: "img1" } }), arq("a3", "l2")];
    const sumiu = () => {
      const d = deps();
      d.ler.mockImplementation(async () => { throw Object.assign(new Error("ENOENT"), { code: "ENOENT" }); });
      return d;
    };
    const f = fake({ artefatos, arquivos });
    await f.aprovar("l1", "l2");
    expect(await publicarCurso(f.db, "e1", "dono", E, sumiu())).toEqual({ ok: false, motivo: "arquivo", nome: "figura.png" });
    expect(f.cursos).toHaveLength(0);
    expect(f.cArqs).toHaveLength(0);
    expect(f.estudo.status).toBe("revisado");
    // republicar: a versão no ar fica inteira
    await publicarCurso(f.db, "e1", "dono", E, deps());
    const antes = JSON.parse(JSON.stringify({ curso: f.cursos[0], arqs: f.cArqs }));
    expect(await publicarCurso(f.db, "e1", "dono", { ...E, titulo: "Outro" }, sumiu())).toEqual({ ok: false, motivo: "arquivo", nome: "figura.png" });
    expect(f.cursos[0]).toEqual(antes.curso);
    expect(f.cArqs).toEqual(antes.arqs);
  });

  it("erro inesperado ao ler o binário (não é arquivo sumido) continua lançando e desfaz", async () => {
    const artefatos = [{ id: "img1", ownerId: "dono", kind: "imagem", title: "F", status: "ready", mime: "image/png", storageRef: "png", meta: {} }];
    const f = fake({ artefatos, arquivos: [arq("a0", "l1"), arq("a1", "l1", { tipo: "imagem", conteudo: null, ref: { studio: "img1" } }), arq("a3", "l2")] });
    await f.aprovar("l1", "l2");
    const d = deps();
    d.ler.mockImplementation(async () => { throw Object.assign(new Error("EACCES"), { code: "EACCES" }); });
    await expect(publicarCurso(f.db, "e1", "dono", E, d)).rejects.toThrow("EACCES");
    expect(f.cursos).toHaveLength(0);
    expect(f.cArqs).toHaveLength(0);
  });

  it("republicar sobe a versão e apaga os arquivos antigos só depois", async () => {
    const f = fake();
    await f.aprovar("l1", "l2");
    await publicarCurso(f.db, "e1", "dono", E, deps());
    const v1 = f.cArqs.map((a) => a.id);
    f.log.splice(0);
    const d = deps();
    const r = await publicarCurso(f.db, "e1", "dono", { ...E, titulo: "Novo nome", precoUsd: 14 }, d);
    expect(r).toEqual({ ok: true, slug: "curso-de-f-sica-abcd", versao: 2 }); // o slug não muda
    expect(d.slug).not.toHaveBeenCalled();
    expect(f.cursos[0]).toMatchObject({ versao: 2, titulo: "Novo nome", precoUsd: 14, status: "publicado" });
    expect(f.cArqs.every((a) => a.versao === 2)).toBe(true);
    expect(f.cArqs.some((a) => v1.includes(a.id))).toBe(false);
    const iUpd = f.log.findIndex((l) => l.startsWith('curso.updateMany {"id"') && l.endsWith("→ 1"));
    const iDel = f.log.indexOf('arq.deleteMany {"lt":2}');
    expect(iUpd).toBeGreaterThan(f.log.lastIndexOf("arq.create v2"));
    expect(iDel).toBeGreaterThan(iUpd);
  });

  it("cópia que falha no meio deixa a versão anterior inteira", async () => {
    const artefatos = [{ id: "img1", ownerId: "dono", kind: "imagem", title: "F", status: "ready", mime: "image/png", storageRef: "png", meta: {} }];
    const f = fake({ artefatos, arquivos: [arq("a0", "l1"), arq("a1", "l1", { tipo: "imagem", conteudo: null, ref: { studio: "img1" } }), arq("a3", "l2")] });
    await f.aprovar("l1", "l2");
    await publicarCurso(f.db, "e1", "dono", E, deps());
    const antes = JSON.parse(JSON.stringify({ curso: f.cursos[0], arqs: f.cArqs }));
    await expect(publicarCurso(f.db, "e1", "dono", { ...E, titulo: "Outro" }, deps({ falhaNa: 1 }))).rejects.toThrow("disco cheio");
    expect(f.cursos[0]).toEqual(antes.curso);
    expect(f.cArqs).toEqual(antes.arqs);
  });

  it("1ª publicação que falha não deixa curso nem arquivos", async () => {
    const artefatos = [{ id: "img1", ownerId: "dono", kind: "imagem", title: "F", status: "ready", mime: "image/png", storageRef: "png", meta: {} }];
    const f = fake({ artefatos, arquivos: [arq("a0", "l1"), arq("a1", "l1", { tipo: "imagem", conteudo: null, ref: { studio: "img1" } }), arq("a3", "l2")] });
    await f.aprovar("l1", "l2");
    await expect(publicarCurso(f.db, "e1", "dono", E, deps({ falhaNa: 1 }))).rejects.toThrow("disco cheio");
    expect(f.cursos).toHaveLength(0);
    expect(f.cArqs).toHaveLength(0);
    expect(f.estudo.status).toBe("revisado");
  });

  it("o curso novo nasce escondido até os arquivos existirem", async () => {
    const f = fake();
    await f.aprovar("l1", "l2");
    await publicarCurso(f.db, "e1", "dono", E, deps());
    const criado = (f.db as any).cursoEstudo.create.mock.calls[0][0].data;
    expect(criado.status).toBe("retirado");
    expect(f.log[0]).toBe("curso.create v1");
    expect(f.log.findIndex((l) => l.startsWith("curso.updateMany"))).toBeGreaterThan(f.log.lastIndexOf("arq.create v1"));
  });

  it("preço fora da lista = invalido (e título/resumo fora do limite)", async () => {
    const f = fake();
    await f.aprovar("l1", "l2");
    for (const e of [
      { ...E, precoUsd: 7 }, { ...E, precoUsd: 0 }, { ...E, precoUsd: "9" as unknown as number }, { ...E, precoUsd: Number.NaN },
      { ...E, titulo: "   " }, { ...E, titulo: "x".repeat(121) }, { ...E, resumo: "x".repeat(281) }, { ...E, resumo: 5 as unknown as string },
    ]) expect(await publicarCurso(f.db, "e1", "dono", e, deps())).toEqual({ ok: false, motivo: "invalido" });
    for (const p of [5, 9, 14, 20]) expect((await publicarCurso(f.db, "e1", "dono", { ...E, precoUsd: p }, deps())).ok).toBe(true);
    expect(f.cursos).toHaveLength(1);
  });
});

const comImagem = () => fake({
  artefatos: [{ id: "img1", ownerId: "dono", kind: "imagem", title: "F", status: "ready", mime: "image/png", storageRef: "png", meta: {} }],
  arquivos: [arq("a0", "l1"), arq("a1", "l1", { tipo: "imagem", conteudo: null, ref: { studio: "img1" } }), arq("a3", "l2")],
});
const portao = () => { let abre!: () => void; const p = new Promise<void>((r) => { abre = r; }); return { p, abre }; };
const ate = async (cond: () => boolean) => { for (let i = 0; i < 200 && !cond(); i++) await new Promise((r) => setTimeout(r, 0)); expect(cond()).toBe(true); };
/** o curso como o leitor vê: as linhas da versão atual */
const lidos = (f: ReturnType<typeof fake>) => f.cArqs.filter((a) => a.cursoId === f.cursos[0].id && a.versao === f.cursos[0].versao);
const destinoDe = (d: { gravar: { mock: { calls: unknown[][] } } }) => String(d.gravar.mock.calls[0][0]);

describe("publicarCurso com tentativas ao mesmo tempo", () => {
  it("duas tentativas na mesma versão: a 2ª bate na ordem 0, devolve mudou e não deixa linha; a versão da 1ª fica inteira", async () => {
    const f = comImagem();
    await f.aprovar("l1", "l2");
    await publicarCurso(f.db, "e1", "dono", E, deps());
    const gA = portao();
    const dA = { ...deps(), gravar: vi.fn(async (_i: string, _e: string, _b: Buffer) => { await gA.p; }) };
    const dB = deps();
    const pA = publicarCurso(f.db, "e1", "dono", { ...E, titulo: "A" }, dA);
    const pB = publicarCurso(f.db, "e1", "dono", { ...E, titulo: "B" }, dB);
    // B leu a mesma versão (2) que A e sai na 1ª linha, sem copiar binário nenhum, enquanto A ainda copia
    expect(await pB).toEqual({ ok: false, motivo: "mudou" });
    expect(f.log).toContain("arq.create v2 P2002");
    expect(dB.gravar).not.toHaveBeenCalled();
    expect(dB.ler).not.toHaveBeenCalled();
    await ate(() => dA.gravar.mock.calls.length === 1); // A parada copiando o binário (lido antes da linha dele)
    expect(f.cArqs.filter((a) => a.versao === 2).map((a) => a.ordem)).toEqual([0, 1]); // só as de A até aqui
    gA.abre();
    expect(await pA).toEqual({ ok: true, slug: "curso-de-f-sica-abcd", versao: 2 });
    expect(f.cursos[0]).toMatchObject({ versao: 2, titulo: "A", status: "publicado" });
    const v = lidos(f);
    expect(v.map((a) => a.ordem)).toEqual([0, 1, 2]);
    expect(destinoDe(dA)).toBe(`curso-${f.cursos[0].id}-${v[1].id}`);
    expect(f.cArqs).toHaveLength(3);
  });

  it("a tentativa que falha nunca apaga os arquivos da versão atual", async () => {
    const f = comImagem();
    await f.aprovar("l1", "l2");
    await publicarCurso(f.db, "e1", "dono", E, deps());
    const gB = portao();
    const dB = { ...deps(), gravar: vi.fn(async (_i: string, _e: string, _b: Buffer) => { await gB.p; throw new Error("disco cheio"); }) };
    const pB = publicarCurso(f.db, "e1", "dono", { ...E, titulo: "B" }, dB);
    await ate(() => dB.gravar.mock.calls.length === 1);
    // a B já gravou linhas na versão 2: a A pula pra 3 (passa de tudo que existe)
    expect(await publicarCurso(f.db, "e1", "dono", { ...E, titulo: "A" }, deps())).toMatchObject({ ok: true, versao: 3 });
    const antes = JSON.parse(JSON.stringify(lidos(f)));
    gB.abre();
    await expect(pB).rejects.toThrow("disco cheio");
    expect(f.cursos[0]).toMatchObject({ versao: 3, titulo: "A", status: "publicado" });
    expect(lidos(f)).toEqual(antes);
    expect(antes).toHaveLength(3);
  });

  it("1ª publicação intercalada: quem perde não apaga o curso de quem venceu", async () => {
    const f = comImagem();
    await f.aprovar("l1", "l2");
    const gA = portao();
    const dA = { ...deps(), gravar: vi.fn(async (_i: string, _e: string, _b: Buffer) => { await gA.p; }) };
    const pA = publicarCurso(f.db, "e1", "dono", { ...E, titulo: "A" }, dA);
    await ate(() => dA.gravar.mock.calls.length === 1);
    // B acha o curso escondido da A e publica por cima
    expect(await publicarCurso(f.db, "e1", "dono", { ...E, titulo: "B" }, deps())).toMatchObject({ ok: true, versao: 2 });
    gA.abre();
    expect(await pA).toEqual({ ok: false, motivo: "mudou" });
    expect(f.cursos).toHaveLength(1);
    expect(f.cursos[0]).toMatchObject({ versao: 2, titulo: "B", status: "publicado" });
    expect(lidos(f)).toHaveLength(3);
    expect(f.cArqs).toHaveLength(3);
  });

  it("1ª publicação: P2002 com o curso de outra tentativa = mudou, sem mexer nele", async () => {
    const f = fake();
    await f.aprovar("l1", "l2");
    const outro = { id: "cX", estudoId: "e1", slug: "outro", versao: 1, status: "retirado", titulo: "Outro" };
    (f.db as any).cursoEstudo.create = vi.fn(async () => { f.cursos.push(outro); throw Object.assign(new Error("dup"), { code: "P2002" }); });
    expect(await publicarCurso(f.db, "e1", "dono", E, deps())).toEqual({ ok: false, motivo: "mudou" });
    expect(f.cursos).toEqual([{ id: "cX", estudoId: "e1", slug: "outro", versao: 1, status: "retirado", titulo: "Outro" }]);
    expect(f.cArqs).toHaveLength(0);
  });

  it("slug repetido (P2002 sem curso do estudo) tenta outro slug", async () => {
    const f = fake();
    await f.aprovar("l1", "l2");
    const real = (f.db as any).cursoEstudo.create;
    let n = 0;
    (f.db as any).cursoEstudo.create = vi.fn(async (a: any) => { if (n++ === 0) throw Object.assign(new Error("dup"), { code: "P2002" }); return real(a); });
    const d = deps();
    expect(await publicarCurso(f.db, "e1", "dono", E, d)).toMatchObject({ ok: true, versao: 1 });
    expect(d.slug).toHaveBeenCalledTimes(2);
  });

  it("status do estudo que não grava não derruba o curso já no ar", async () => {
    const f = fake();
    await f.aprovar("l1", "l2");
    (f.db as any).estudo.update = vi.fn(async () => { throw new Error("mongo caiu"); });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(await publicarCurso(f.db, "e1", "dono", E, deps())).toMatchObject({ ok: true, versao: 1 });
    expect(f.cursos[0].status).toBe("publicado");
    warn.mockRestore();
  });
});

describe("retirarCurso", () => {
  it("dono retira; editor 403; estranho ou sem curso 404", async () => {
    const f = fake({ membros: { ed: "editor" } });
    expect(await retirarCurso(f.db, "e1", "dono")).toEqual({ ok: false, motivo: "nao_existe" });
    await f.aprovar("l1", "l2");
    await publicarCurso(f.db, "e1", "dono", E, deps());
    expect(await retirarCurso(f.db, "e1", "ed")).toEqual({ ok: false, motivo: "sem_permissao" });
    expect(await retirarCurso(f.db, "e1", "estranho")).toEqual({ ok: false, motivo: "nao_existe" });
    expect(await retirarCurso(f.db, "e1", "dono")).toEqual({ ok: true });
    expect(f.cursos[0].status).toBe("retirado");
    expect(f.cArqs).toHaveLength(3);
  });
});

describe("apagarEstudo com curso", () => {
  it("apagar o estudo retira o curso e não apaga os arquivos do curso", async () => {
    const f = fake();
    await f.aprovar("l1", "l2");
    await publicarCurso(f.db, "e1", "dono", E, deps());
    const del = (f.db as any).cursoEstudoArquivo.deleteMany;
    del.mockClear();
    expect(await apagarEstudo(f.db as unknown as EstudoDb, "e1", "dono")).toEqual({ ok: true });
    expect(f.cursos[0].status).toBe("retirado");
    expect(f.cArqs).toHaveLength(3);
    expect(del).not.toHaveBeenCalled();
    expect((f.db as any).cursoEstudo.delete).not.toHaveBeenCalled();
  });

  it("apagar o estudo apaga as revisões dele (sem órfãs) e mantém os arquivos e a prova do curso", async () => {
    const f = fake();
    await f.aprovar("l1", "l2");
    await publicarCurso(f.db, "e1", "dono", E, deps());
    f.revisoes.push({ estudoId: "outro", noId: "x", hash: "h", veredito: "aprovada", problemas: [], prova: [] });
    expect(await apagarEstudo(f.db as unknown as EstudoDb, "e1", "dono")).toEqual({ ok: true });
    expect((f.db as any).estudoRevisao.deleteMany).toHaveBeenCalledWith({ where: { estudoId: "e1" } });
    expect(f.revisoes.map((r) => r.estudoId)).toEqual(["outro"]);
    expect(f.cArqs).toHaveLength(3);
    expect(Object.keys(f.cursos[0].provas).sort()).toEqual(["l1", "l2"]);
  });
});

describe("slugDoCurso", () => {
  it("título slugificado até 60 + 4 letras aleatórias", () => {
    expect(slugDoCurso("Física Quântica: o básico!")).toMatch(/^fisica-quantica-o-basico-[a-z0-9]{4}$/);
    const s = slugDoCurso("a".repeat(200));
    expect(s).toMatch(/^a{60}-[a-z0-9]{4}$/);
    expect(slugDoCurso("!!!")).toMatch(/^curso-[a-z0-9]{4}$/);
  });
});
