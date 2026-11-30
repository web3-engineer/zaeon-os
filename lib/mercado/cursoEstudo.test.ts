/** Estudo revisado vira curso · ler o curso comprado (prévia pra todos, o resto só pra quem comprou/o dono) e a prova. */
import { describe, it, expect, vi } from "vitest";
import {
  CURSO_ESTUDO_PREFIXO, arquivoDoCurso, cursoEstudoParaLeitor, cursoIdDoEstudo, licoesDoCursoEstudoComprado, type DbCursoEstudo,
} from "./cursoEstudo";
import { corrigirProva } from "@/lib/quest/prova";
import { registrarTentativa, type DbQuest, type EfeitosQuest } from "@/lib/quest/server";
import { issueCredential, type CredentialDb } from "@/lib/solana/credentials";

const CID = "c".repeat(24), DONO = "d".repeat(24), ALUNO = "a".repeat(24), OUTRO = "b".repeat(24);
const choice = (i: number) => ({ kind: "q-choice", block: { text: `P${i}?`, marks: 1, options: [{ text: "certa", isCorrect: true, explanation: "isso" }, { text: "b", isCorrect: false }, { text: "c", isCorrect: false }] } });
const prova = () => [1, 2, 3, 4, 5].map(choice);
const arvore = [
  { id: "m1", tipo: "modulo", titulo: "Módulo 1", filhos: [
    { id: "l1", tipo: "licao", titulo: "Lição 1", filhos: [{ id: "p1", tipo: "pasta", titulo: "Pasta", filhos: [] }] },
    { id: "l2", tipo: "licao", titulo: "Lição 2", filhos: [] },
  ] },
];
const STUDIO_META = { tipo: "studio", kind: "diagram", titulo: "Suturas", status: "done", temArquivo: true, meta: { a: 1 }, arquivo: { storageRef: "html", mime: "text/html" } };

function fake(o: { status?: string; versao?: number; compras?: string[] } = {}) {
  const curso: any = {
    id: CID, estudoId: "e".repeat(24), autorId: DONO, slug: "fisica-x7k2", titulo: "Física", resumo: "Um resumo.", precoUsd: 9,
    arvore, provas: { l1: { estudo: "texto l1", prova: prova() }, l2: { estudo: "texto l2", prova: prova() } },
    versao: o.versao ?? 2, status: o.status ?? "publicado",
  };
  const rows: any[] = [
    { id: "f".repeat(24), cursoId: CID, versao: 1, noId: "l1", nome: "velho.md", tipo: "texto", lang: null, conteudo: "versão velha", ref: null, meta: null, ordem: 0 },
    { id: "1".repeat(24), cursoId: CID, versao: 2, noId: "l1", nome: "a.md", tipo: "texto", lang: null, conteudo: "texto novo", ref: null, meta: null, ordem: 0 },
    { id: "2".repeat(24), cursoId: CID, versao: 2, noId: "p1", nome: "diagrama", tipo: "diagrama", lang: null, conteudo: "", ref: { kind: "diagram" }, meta: STUDIO_META, ordem: 1 },
    { id: "3".repeat(24), cursoId: CID, versao: 2, noId: "l2", nome: "b.ts", tipo: "codigo", lang: "ts", conteudo: "const x = 1", ref: null, meta: null, ordem: 2 },
  ];
  const compras = o.compras ?? [ALUNO];
  const match = (r: any, w: any) => Object.entries(w).every(([k, v]) => r[k] === v);
  const db: DbCursoEstudo = {
    cursoEstudo: { findUnique: vi.fn(async ({ where }: any) => (match(curso, where) ? { ...curso } : null)) },
    cursoEstudoArquivo: {
      findMany: vi.fn(async ({ where }: any) => rows.filter((r) => match(r, where)).sort((a, b) => a.ordem - b.ordem)),
      findFirst: vi.fn(async ({ where }: any) => rows.find((r) => match(r, where)) ?? null),
      count: vi.fn(async ({ where }: any) => rows.filter((r) => match(r, where)).length),
    },
    compra: { count: vi.fn(async ({ where }: any) => (where.cursoEstudoId === CID && where.status === "confirmada" && compras.includes(where.userId) ? 1 : 0)) },
    user: { findUnique: vi.fn(async ({ where }: any) => (where.id === DONO ? { name: "Ana Dona" } : null)) },
  };
  return { db, curso, rows };
}

describe("cursoEstudoParaLeitor", () => {
  it("prévia sem login só com títulos (nem arquivo, nem prova, nem gabarito)", async () => {
    const { db } = fake();
    const r = await cursoEstudoParaLeitor(db, null, "fisica-x7k2");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.acesso).toBe("nao");
    expect(r.prévia).toEqual({
      slug: "fisica-x7k2", titulo: "Física", resumo: "Um resumo.", autor: "Ana Dona", precoUsd: 9,
      arvore: [{ id: "m1", tipo: "modulo", titulo: "Módulo 1", filhos: [
        { id: "l1", tipo: "licao", titulo: "Lição 1", filhos: [{ id: "p1", tipo: "pasta", titulo: "Pasta", filhos: [] }] },
        { id: "l2", tipo: "licao", titulo: "Lição 2", filhos: [] },
      ] }],
      licoes: 2, arquivos: 3,
    });
    expect(r.arquivos).toBeUndefined();
    expect(r.provas).toBeUndefined();
    expect(r.cursoId).toBeUndefined();
    const texto = JSON.stringify(r);
    for (const k of ["texto novo", "texto l1", "isCorrect", "P1?", "storageRef"]) expect(texto).not.toContain(k);
    expect(db.cursoEstudoArquivo.findMany).not.toHaveBeenCalled();
  });

  it("quem não comprou (logado) também só vê a prévia", async () => {
    const { db } = fake();
    const r = await cursoEstudoParaLeitor(db, OUTRO, "fisica-x7k2");
    expect(r.ok && r.acesso).toBe("nao");
    expect(r.ok && r.arquivos).toBeUndefined();
  });

  it("quem comprou lê a versão ATUAL: os arquivos dela e a prova sem gabarito", async () => {
    const { db } = fake();
    const r = await cursoEstudoParaLeitor(db, ALUNO, "fisica-x7k2");
    if (!r.ok) throw new Error("devia abrir");
    expect(r.acesso).toBe("comprou");
    expect(r.arquivos?.map((a) => a.id)).toEqual(["1".repeat(24), "2".repeat(24), "3".repeat(24)]);
    expect(r.arquivos?.[0]).toEqual({ id: "1".repeat(24), noId: "l1", nome: "a.md", tipo: "texto", conteudo: "texto novo" });
    // o arquivo do Studio copiado vem marcado (`studio: true`): o leitor busca o conteúdo pela rota de arquivos do curso
    expect(r.arquivos?.[1]).toEqual({ id: "2".repeat(24), noId: "p1", nome: "diagrama", tipo: "diagrama", conteudo: "", ref: { kind: "diagram" }, studio: true });
    expect(r.arquivos?.[0].studio).toBeUndefined();
    // o id da prova (cursoId "estudo:<id>") vai pra quem tem acesso
    expect(r.cursoId).toBe(`estudo:${CID}`);
    expect(r.arquivos?.[2]).toMatchObject({ lang: "ts" });
    expect(r.provas?.l1.estudo).toBe("texto l1");
    expect(r.provas?.l1.prova).toHaveLength(5);
    expect(r.provas?.l1.prova[0]).toEqual({ tipo: "escolha", enunciado: "P1?", opcoes: ["certa", "b", "c"], pontos: 1 });
    const texto = JSON.stringify(r);
    for (const k of ["versão velha", "isCorrect", "correta", "explicacao", "storageRef", '"arquivo"']) expect(texto).not.toContain(k);
  });

  it("o dono abre o próprio curso", async () => {
    const { db } = fake();
    const r = await cursoEstudoParaLeitor(db, DONO, "fisica-x7k2");
    expect(r.ok && r.acesso).toBe("dono");
    expect(r.ok && r.arquivos?.length).toBe(3);
    expect(r.ok && r.cursoId).toBe(`estudo:${CID}`);
  });

  it("retirado: quem comprou e o dono seguem lendo; os outros (e o anônimo) não veem nem a prévia", async () => {
    const { db } = fake({ status: "retirado" });
    expect((await cursoEstudoParaLeitor(db, ALUNO, "fisica-x7k2")).ok).toBe(true);
    expect((await cursoEstudoParaLeitor(db, DONO, "fisica-x7k2")).ok).toBe(true);
    expect(await cursoEstudoParaLeitor(db, OUTRO, "fisica-x7k2")).toEqual({ ok: false });
    expect(await cursoEstudoParaLeitor(db, null, "fisica-x7k2")).toEqual({ ok: false });
  });

  it("slug que não existe → ok:false", async () => {
    const { db } = fake();
    expect(await cursoEstudoParaLeitor(db, ALUNO, "nada")).toEqual({ ok: false });
  });
});

describe("arquivoDoCurso", () => {
  it("quem comprou pega o arquivo da versão atual; a versão velha e outro id não", async () => {
    const { db } = fake();
    const r = await arquivoDoCurso(db, ALUNO, "fisica-x7k2", "2".repeat(24));
    expect(r?.cursoId).toBe(CID);
    expect(r?.arquivo.meta).toEqual(STUDIO_META);
    expect(await arquivoDoCurso(db, ALUNO, "fisica-x7k2", "f".repeat(24))).toBeNull();
    expect(await arquivoDoCurso(db, ALUNO, "fisica-x7k2", "../x")).toBeNull();
  });
  it("quem não comprou / anônimo → null sem nem procurar o arquivo", async () => {
    const { db } = fake();
    expect(await arquivoDoCurso(db, OUTRO, "fisica-x7k2", "1".repeat(24))).toBeNull();
    expect(await arquivoDoCurso(db, null, "fisica-x7k2", "1".repeat(24))).toBeNull();
    expect(db.cursoEstudoArquivo.findFirst).not.toHaveBeenCalled();
  });
  it("retirado: quem comprou segue lendo o arquivo", async () => {
    const { db } = fake({ status: "retirado" });
    expect(await arquivoDoCurso(db, ALUNO, "fisica-x7k2", "1".repeat(24))).not.toBeNull();
  });
});

describe("licoesDoCursoEstudoComprado", () => {
  it("prefixo e id da prova", () => {
    expect(CURSO_ESTUDO_PREFIXO).toBe("estudo:");
    expect(cursoIdDoEstudo(CID)).toBe(`estudo:${CID}`);
  });
  it("comprou → as lições da versão atual com o gabarito (só no servidor); corrige certo", async () => {
    const { db } = fake();
    const r = await licoesDoCursoEstudoComprado(db, ALUNO, cursoIdDoEstudo(CID));
    if (!r.ok) throw new Error("devia abrir");
    expect(r.cursoId).toBe(`estudo:${CID}`);
    expect(r.titulo).toBe("Curso: Física");
    expect(Object.keys(r.licoesPorNo)).toEqual(["l1", "l2"]);
    const certas = [0, 1, 2, 3, 4].map((i) => ({ i, opcao: 0 }));
    expect(corrigirProva(r.licoesPorNo.l1, certas)).toMatchObject({ aprovado: true, acertos: 5, total: 5 });
    expect(corrigirProva(r.licoesPorNo.l1, [])).toMatchObject({ aprovado: false });
  });
  it("não comprou → nao_comprado; dono → autor; id ruim/inexistente → nao_existe", async () => {
    const { db } = fake();
    expect(await licoesDoCursoEstudoComprado(db, OUTRO, cursoIdDoEstudo(CID))).toEqual({ ok: false, code: "nao_comprado" });
    expect(await licoesDoCursoEstudoComprado(db, DONO, cursoIdDoEstudo(CID))).toEqual({ ok: false, code: "autor" });
    expect(await licoesDoCursoEstudoComprado(db, ALUNO, "estudo:xyz")).toEqual({ ok: false, code: "nao_existe" });
    expect(await licoesDoCursoEstudoComprado(db, ALUNO, cursoIdDoEstudo("9".repeat(24)))).toEqual({ ok: false, code: "nao_existe" });
  });
  it("retirado: quem comprou ainda faz a prova", async () => {
    const { db } = fake({ status: "retirado" });
    expect((await licoesDoCursoEstudoComprado(db, ALUNO, cursoIdDoEstudo(CID))).ok).toBe(true);
  });
});

describe("concluir de novo (versão nova do curso) não duplica a credencial", () => {
  it("a 2ª conclusão chama o fecho com o MESMO refId; a camada de credencial devolve a que já existe", async () => {
    // banco da prova (questProva) em memória
    const linhas: any[] = [];
    const qdb: DbQuest = {
      questProva: {
        count: async ({ where }: any) => linhas.filter((l) => l.userId === where.userId && l.cursoId === where.cursoId && l.noId === where.noId).length,
        create: async ({ data }: any) => { linhas.push({ id: `q${linhas.length}`, ...data }); return { id: `q${linhas.length - 1}` }; },
        delete: async () => undefined,
        findMany: async ({ where }: any) => linhas.filter((l) => l.userId === where.userId && l.cursoId === where.cursoId && l.aprovado === where.aprovado),
      },
    };
    // a camada de credencial DE VERDADE com um banco em memória (único por userId+type+refId) e o Crossmint falso
    const creds: any[] = [];
    const cdb = {
      credential: {
        findUnique: async ({ where }: any) => {
          if (where.id) return creds.find((c) => c.id === where.id) ?? null;
          const k = where.userId_type_refId;
          return creds.find((c) => c.userId === k.userId && c.type === k.type && c.refId === k.refId) ?? null;
        },
        findMany: async () => creds,
        create: async ({ data }: any) => { const r = { id: `c${creds.length}`, ...data }; creds.push(r); return r; },
        update: async ({ where, data }: any) => Object.assign(creds.find((c) => c.id === where.id), data),
      },
      user: { findUnique: async () => ({ email: "aluno@zaeon.space", solanaWallet: null }), update: async () => undefined },
    } as unknown as CredentialDb;
    for (const [k, v] of Object.entries({ CROSSMINT_SERVER_KEY: "sk_test", CROSSMINT_COLLECTION_ID: "col", SOLANA_NETWORK: "devnet" })) vi.stubEnv(k, v);
    const mint = vi.fn(async () => ({ id: "nft_1" }));
    const crossmint = { mint, getNft: vi.fn(), getAction: vi.fn() } as never;
    const pendentes: Promise<unknown>[] = [];
    const grants: string[] = [];
    const efeitos: EfeitosQuest = {
      grant: async (_db, input) => { grants.push(`${input.source}:${input.refId}`); },
      // o mesmo refId que efeitosReais manda pro onCourseCompleted ("quest:<cursoId>")
      aoConcluir: (userId, cursoId, titulo) => { pendentes.push(issueCredential(userId, { type: "course", refId: `quest:${cursoId}`, title: titulo }, { db: cdb, crossmint, log: () => {} })); },
    };
    const cursoId = cursoIdDoEstudo(CID);
    const ok = { acertos: 5, total: 5, aprovado: true };
    // versão 1: l1 e l2 → concluiu
    await registrarTentativa(qdb, { userId: ALUNO, cursoId, noId: "l1", titulo: "Curso: Física", resultado: ok, nos: ["l1", "l2"] }, efeitos);
    const v1 = await registrarTentativa(qdb, { userId: ALUNO, cursoId, noId: "l2", titulo: "Curso: Física", resultado: ok, nos: ["l1", "l2"] }, efeitos);
    expect(v1.ok && v1.completou).toBe(true);
    await Promise.all(pendentes);
    // versão 2 ganhou a lição l3: aprovou ela → concluiu de novo
    const v2 = await registrarTentativa(qdb, { userId: ALUNO, cursoId, noId: "l3", titulo: "Curso: Física", resultado: ok, nos: ["l1", "l2", "l3"] }, efeitos);
    expect(v2.ok && v2.completou).toBe(true);
    await Promise.all(pendentes);
    expect(pendentes).toHaveLength(2);
    expect(creds).toHaveLength(1);
    expect(mint).toHaveBeenCalledTimes(1);
    expect(creds[0]).toMatchObject({ refId: `quest:estudo:${CID}`, type: "course" });
    // o AURA de conclusão também vai pelo mesmo refId (grantAura é idempotente por userId+source+refId)
    expect(grants.filter((g) => g.startsWith("quest_completed:"))).toEqual([`quest_completed:${cursoId}`, `quest_completed:${cursoId}`]);
    vi.unstubAllEnvs();
  });
});
