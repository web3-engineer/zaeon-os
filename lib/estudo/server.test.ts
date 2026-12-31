import { describe, expect, it, vi } from "vitest";
import { estudoArtefatoOn } from "./flag";
import { apagarArquivo, apagarEstudo, conteudoDoArquivo, criarArquivo, criarEstudo, editarConteudo, lerDadosDoMapa, lerEstudo, ligarConversa, listarEstudos, moverArquivo, renomearArquivo, renomearEstudo, salvarArvore, type ConteudoDb, type EstudoDb, type LigarDb } from "./server";

/** db falso em memória (só o que o repositório usa) */
function fake() {
  let n = 0; const id = () => String(++n).padStart(24, "0");
  let t = 1000; const agora = () => new Date(t++);
  const estudos: any[] = [], membros: any[] = [], arqs: any[] = [], convites: any[] = [], convs: any[] = [];
  const users: Record<string, string> = {};
  const db: EstudoDb = {
    estudo: {
      findUnique: async ({ where }) => estudos.find((e) => e.id === where.id) ?? null,
      findMany: async ({ where }: any) => estudos.filter((e) => where.OR.some((c: any) => c.ownerId ? e.ownerId === c.ownerId : c.id.in.includes(e.id))).sort((a, b) => b.updatedAt - a.updatedAt),
      create: async ({ data }) => { const e = { id: id(), rev: 0, status: "rascunho", createdAt: agora(), updatedAt: agora(), ...data }; estudos.push(e); return e as any; },
      delete: async ({ where }) => { estudos.splice(estudos.findIndex((x) => x.id === where.id), 1); },
      updateMany: async ({ where, data }) => { const e = estudos.find((x) => x.id === where.id && x.rev === where.rev); if (!e) return { count: 0 }; Object.assign(e, data, { updatedAt: agora() }); return { count: 1 }; },
      update: async ({ where, data }) => { const e = estudos.find((x) => x.id === where.id)!; Object.assign(e, data, { updatedAt: agora() }); return e; },
    },
    estudoMembro: {
      findUnique: async ({ where }) => membros.find((m) => m.estudoId === where.estudoId_userId.estudoId && m.userId === where.estudoId_userId.userId) ?? null,
      findMany: async ({ where }) => ("userId" in where ? membros.filter((m) => m.userId === where.userId) : membros.filter((m) => where.estudoId.in.includes(m.estudoId))),
      deleteMany: async ({ where }) => { for (let i = membros.length - 1; i >= 0; i--) if (membros[i].estudoId === where.estudoId) membros.splice(i, 1); },
    },
    estudoArquivo: {
      findUnique: async ({ where }) => arqs.find((a) => a.id === where.id) ?? null,
      findFirst: async ({ where }) => arqs.find((a) => a.estudoId === where.estudoId && a.chave === where.chave) ?? null,
      findMany: async ({ where }: any) => arqs.filter((a) => a.estudoId === where.estudoId && (where.noId === undefined || a.noId === where.noId)),
      create: async ({ data }) => { const a = { id: id(), createdAt: agora(), ...data }; arqs.push(a); return a as any; },
      update: async ({ where, data }) => { const a = arqs.find((x) => x.id === where.id)!; Object.assign(a, data); return a; },
      delete: async ({ where }) => { arqs.splice(arqs.findIndex((x) => x.id === where.id), 1); },
      deleteMany: async ({ where }) => { for (let i = arqs.length - 1; i >= 0; i--) if (arqs[i].estudoId === where.estudoId) arqs.splice(i, 1); },
    },
    conviteEstudo: { deleteMany: async ({ where }) => { for (let i = convites.length - 1; i >= 0; i--) if (convites[i].estudoId === where.estudoId) convites.splice(i, 1); } },
    conversation: { updateMany: async ({ where, data }) => { convs.filter((c) => c.estudoId === where.estudoId).forEach((c) => Object.assign(c, data)); } },
    user: { findMany: async ({ where }) => where.id.in.filter((i) => users[i]).map((i) => ({ id: i, name: users[i] })) },
  };
  return { db, estudos, membros, arqs, convites, convs, users };
}
const ARV = [{ id: "m1", tipo: "modulo", titulo: "M", filhos: [{ id: "l1", tipo: "licao", titulo: "L", filhos: [] }, { id: "l2", tipo: "licao", titulo: "L2", filhos: [] }] }];
const novoArq = (estudoId: string, o: any = {}) => ({ estudoId, noId: "l1", nome: "resumo.md", tipo: "texto" as const, origem: "chat" as const, autorId: "dono", chave: "k1", ...o });

async function cenario() {
  const f = fake();
  const e = await criarEstudo(f.db, { ownerId: "dono", titulo: "T", arvore: ARV });
  f.membros.push({ estudoId: e.id, userId: "ed", papel: "editor" }, { estudoId: e.id, userId: "le", papel: "leitor" });
  return { ...f, e };
}

describe("flag", () => {
  it("só com ESTUDO_ARTEFATO=1", () => {
    expect(estudoArtefatoOn({})).toBe(false);
    expect(estudoArtefatoOn({ ESTUDO_ARTEFATO: "1" })).toBe(true);
  });
});

describe("papéis", () => {
  it("leitor lê mas não escreve; estranho não vê", async () => {
    const { db, e } = await cenario();
    expect(await lerEstudo(db, e.id, "le")).toMatchObject({ papel: "leitor" });
    expect(await salvarArvore(db, e.id, "le", { arvore: ARV, rev: 0 })).toEqual({ ok: false, motivo: "sem_permissao" });
    const c = await criarArquivo(db, novoArq(e.id));
    if (!c.ok) throw new Error();
    expect(await moverArquivo(db, e.id, "le", c.id, "l2")).toEqual({ ok: false, motivo: "sem_permissao" });
    expect(await apagarArquivo(db, e.id, "le", c.id)).toEqual({ ok: false, motivo: "sem_permissao" });
    expect(await lerEstudo(db, e.id, "estranho")).toBeNull();
    expect(await salvarArvore(db, e.id, "estranho", { arvore: ARV, rev: 0 })).toEqual({ ok: false, motivo: "nao_existe" });
  });
  it("lerEstudo traz o primeiro nome do autor", async () => {
    const { db, e, users } = await cenario();
    users.dono = "Maria Souza";
    await criarArquivo(db, novoArq(e.id));
    const r = await lerEstudo(db, e.id, "ed");
    expect(r?.arquivos[0].autorNome).toBe("Maria");
  });
  it("lerDadosDoMapa: pede só nó/autor/data ao banco e nunca devolve o conteúdo", async () => {
    const { db, e, users } = await cenario();
    users.dono = "Maria Souza";
    await criarArquivo(db, novoArq(e.id));
    const espia = vi.spyOn(db.estudoArquivo, "findMany");
    const r = await lerDadosDoMapa(db, e.id, "ed");
    expect(espia.mock.calls[0][0]).toMatchObject({ select: { noId: true, autorId: true, createdAt: true } });
    expect(Object.keys(r!.arquivos[0]).sort()).toEqual(["autorId", "autorNome", "criadoEm", "noId"]);
    expect(r!.arquivos[0].autorNome).toBe("Maria");
    expect(await lerDadosDoMapa(db, e.id, "estranho")).toBeNull();
  });
});

describe("salvarArvore", () => {
  it("rev velho = conflito com o atual; rev certo sobe", async () => {
    const { db, e } = await cenario();
    expect(await salvarArvore(db, e.id, "ed", { arvore: ARV, rev: 0 })).toEqual({ ok: true, rev: 1 });
    const r = await salvarArvore(db, e.id, "dono", { arvore: ARV, rev: 0 });
    expect(r).toMatchObject({ ok: false, motivo: "conflito", atual: { rev: 1 } });
    expect(await salvarArvore(db, e.id, "dono", { arvore: ARV, rev: 1 })).toEqual({ ok: true, rev: 2 });
  });
  it("árvore inválida é recusada", async () => {
    const { db, e } = await cenario();
    expect(await salvarArvore(db, e.id, "dono", { arvore: "x", rev: 0 })).toEqual({ ok: false, motivo: "invalida" });
  });
});

describe("criarArquivo", () => {
  it("mesma chave 2x = um registro", async () => {
    const { db, e, arqs } = await cenario();
    const a = await criarArquivo(db, novoArq(e.id));
    const b = await criarArquivo(db, novoArq(e.id));
    expect(a).toMatchObject({ ok: true, novo: true });
    expect(b).toMatchObject({ ok: true, novo: false });
    expect(arqs).toHaveLength(1);
  });
  it("nome repetido no nó ganha -2", async () => {
    const { db, e, arqs } = await cenario();
    await criarArquivo(db, novoArq(e.id, { chave: "a" }));
    await criarArquivo(db, novoArq(e.id, { chave: "b" }));
    expect(arqs.map((a) => a.nome)).toEqual(["resumo.md", "resumo-2.md"]);
  });
  it("nó inexistente é recusado", async () => {
    const { db, e } = await cenario();
    expect(await criarArquivo(db, novoArq(e.id, { noId: "zzz" }))).toEqual({ ok: false, motivo: "no_invalido" });
  });
  it("corrida P2002 devolve o existente", async () => {
    const { db, e, arqs } = await cenario();
    const original = db.estudoArquivo.findFirst; let primeira = true;
    db.estudoArquivo.findFirst = async (a) => { if (primeira) { primeira = false; return null; } return original(a); };
    db.estudoArquivo.create = async () => { arqs.push({ id: "x", estudoId: e.id, chave: "k1" }); throw Object.assign(new Error("dup"), { code: "P2002" }); };
    expect(await criarArquivo(db, novoArq(e.id))).toEqual({ ok: true, id: "x", novo: false });
  });
});

describe("mover / renomear / apagar", () => {
  it("mover pra nó inexistente = no_invalido; pra existente funciona", async () => {
    const { db, e, arqs } = await cenario();
    const c = await criarArquivo(db, novoArq(e.id));
    if (!c.ok) throw new Error();
    expect(await moverArquivo(db, e.id, "ed", c.id, "nada")).toEqual({ ok: false, motivo: "no_invalido" });
    expect(await moverArquivo(db, e.id, "ed", c.id, "l2")).toEqual({ ok: true });
    expect(arqs[0].noId).toBe("l2");
    expect(await renomearArquivo(db, e.id, "ed", c.id, "novo.md")).toEqual({ ok: true, nome: "novo.md" });
    expect(await apagarArquivo(db, e.id, "dono", c.id)).toEqual({ ok: true });
    expect(arqs).toHaveLength(0);
  });
  it("editarConteudo: o editor salva texto; Studio/Pesquisa e aula não mudam por aqui", async () => {
    const { db, e, arqs } = await cenario();
    const c = await criarArquivo(db, novoArq(e.id));
    if (!c.ok) throw new Error();
    expect(await editarConteudo(db, e.id, "ed", c.id, "minhas notas")).toEqual({ ok: true });
    expect(arqs[0].conteudo).toBe("minhas notas");
    arqs[0].ref = { studio: "s1" };
    expect(await editarConteudo(db, e.id, "ed", c.id, "x")).toEqual({ ok: false, motivo: "sem_permissao" });
    arqs[0].ref = null; arqs[0].tipo = "aula";
    expect(await editarConteudo(db, e.id, "ed", c.id, "x")).toEqual({ ok: false, motivo: "sem_permissao" });
    expect(arqs[0].conteudo).toBe("minhas notas");
  });
});

describe("listarEstudos", () => {
  it("traz o meu e o de outro onde sou editor, com papel", async () => {
    const { db, e, users } = await cenario();
    users.dono = "Ana Lima";
    const meu = await criarEstudo(db, { ownerId: "ed", titulo: "Meu", arvore: ARV });
    const l = await listarEstudos(db, "ed");
    expect(l.map((x) => [x.id, x.papel]).sort()).toEqual([[e.id, "editor"], [meu.id, "dono"]].sort());
    expect(l.find((x) => x.id === e.id)?.donoNome).toBe("Ana");
    expect(await listarEstudos(db, "estranho")).toEqual([]);
  });
  it("a pasta: os autores (sem quem pede, o dono na frente), quantas pessoas e os módulos", async () => {
    const { db, e, users } = await cenario();
    Object.assign(users, { dono: "Ana Lima", le: "Bia Reis", ed: "Edu Sá" });
    const daEd = (await listarEstudos(db, "ed")).find((x) => x.id === e.id)!;
    expect(daEd).toMatchObject({ autores: ["Ana", "Bia"], pessoas: 3, modulos: ["M"] });
    expect((await listarEstudos(db, "dono"))[0]).toMatchObject({ autores: ["Edu", "Bia"], pessoas: 3 });
    const so = await criarEstudo(db, { ownerId: "ed", titulo: "Só", arvore: [] });
    expect((await listarEstudos(db, "ed")).find((x) => x.id === so.id)).toMatchObject({ autores: [], pessoas: 1, modulos: [] });
  });
});

describe("apagarEstudo", () => {
  it("dono apaga tudo e solta as conversas; editor = sem_permissao; estranho = nao_existe", async () => {
    const { db, e, estudos, membros, arqs, convites, convs } = await cenario();
    await criarArquivo(db, novoArq(e.id));
    convites.push({ estudoId: e.id, paraId: "x" });
    convs.push({ estudoId: e.id, noId: "l1" }, { estudoId: "outro", noId: "l1" });
    expect(await apagarEstudo(db, e.id, "ed")).toEqual({ ok: false, motivo: "sem_permissao" });
    expect(await apagarEstudo(db, e.id, "estranho")).toEqual({ ok: false, motivo: "nao_existe" });
    expect(estudos).toHaveLength(1);
    expect(await apagarEstudo(db, e.id, "dono")).toEqual({ ok: true });
    expect([estudos, membros, arqs, convites].map((l) => l.length)).toEqual([0, 0, 0, 0]);
    expect(convs).toEqual([{ estudoId: null, noId: null }, { estudoId: "outro", noId: "l1" }]);
  });
});

describe("ligarConversa", () => {
  /** o db do cenário + conversation.update (a conversa que o ensure criou) */
  async function comConversas() {
    const c = await cenario();
    const convs: Record<string, any> = {};
    const ensure = async (userId: string, surface: string, scopeId: string) => {
      const id = `c-${userId}-${scopeId}`;
      convs[id] ??= { id, userId, surface, scopeId, estudoId: null, noId: null };
      return id;
    };
    const db: LigarDb = { ...c.db, conversation: { ...c.db.conversation, update: async ({ where, data }) => { Object.assign(convs[where.id], data); return convs[where.id]; } } };
    return { ...c, db, convs, ensure };
  }
  it("editor liga a SUA conversa à lição (cria se não existe)", async () => {
    const { db, e, convs, ensure } = await comConversas();
    expect(await ligarConversa(db, e.id, "ed", "t1", "l2", ensure)).toEqual({ ok: true });
    expect(convs["c-ed-t1"]).toMatchObject({ userId: "ed", surface: "estudos", scopeId: "t1", estudoId: e.id, noId: "l2" });
  });
  it("religar troca a lição", async () => {
    const { db, e, convs, ensure } = await comConversas();
    await ligarConversa(db, e.id, "dono", "t1", "l1", ensure);
    await ligarConversa(db, e.id, "dono", "t1", "l2", ensure);
    expect(convs["c-dono-t1"].noId).toBe("l2");
  });
  it("leitor = sem_permissao; estranho = nao_existe; nó que não existe = no_invalido; nada é criado", async () => {
    const { db, e, convs, ensure } = await comConversas();
    expect(await ligarConversa(db, e.id, "le", "t1", "l1", ensure)).toEqual({ ok: false, motivo: "sem_permissao" });
    expect(await ligarConversa(db, e.id, "estranho", "t1", "l1", ensure)).toEqual({ ok: false, motivo: "nao_existe" });
    expect(await ligarConversa(db, e.id, "ed", "t1", "zz", ensure)).toEqual({ ok: false, motivo: "no_invalido" });
    expect(Object.keys(convs)).toEqual([]);
  });
});

describe("renomearEstudo", () => {
  it("dono e editor renomeiam (corta espaço); leitor = sem_permissao; estranho = nao_existe; vazio = invalida", async () => {
    const { db, e, estudos } = await cenario();
    expect(await renomearEstudo(db, e.id, "dono", "  Anatomia  ")).toEqual({ ok: true, titulo: "Anatomia" });
    expect(estudos[0].titulo).toBe("Anatomia");
    expect(await renomearEstudo(db, e.id, "ed", "Crânio")).toEqual({ ok: true, titulo: "Crânio" });
    expect(await renomearEstudo(db, e.id, "le", "X")).toEqual({ ok: false, motivo: "sem_permissao" });
    expect(await renomearEstudo(db, e.id, "estranho", "X")).toEqual({ ok: false, motivo: "nao_existe" });
    expect(await renomearEstudo(db, e.id, "dono", "   ")).toEqual({ ok: false, motivo: "invalida" });
    expect(await renomearEstudo(db, e.id, "dono", "x".repeat(121))).toEqual({ ok: false, motivo: "invalida" });
    expect(estudos[0].titulo).toBe("Crânio");
  });
});

describe("conteudoDoArquivo — o membro lê o artefato que OUTRA pessoa salvou no estudo", () => {
  async function comRefs() {
    const c = await cenario();
    const arts: any[] = [{ id: "art1", ownerId: "dono", kind: "diagram", title: "Suturas", status: "done", mime: "text/html", storageRef: "html", meta: { x: 1 } }];
    const works: any[] = [{ id: "w1", userId: "dono", title: "TCC", secoes: [{ id: "s1", titulo: "Intro", corpo: "Oi" }, { lixo: true }] }];
    const db: ConteudoDb = {
      ...c.db,
      studioArtifact: { findUnique: async ({ where }) => arts.find((a) => a.id === where.id) ?? null },
      researchWork: { findUnique: async ({ where }) => works.find((w) => w.id === where.id) ?? null },
    };
    const st = await criarArquivo(db, novoArq(c.e.id, { nome: "Suturas", tipo: "diagrama", ref: { studio: "art1", kind: "diagram" }, chave: "studio:art1" }));
    const rs = await criarArquivo(db, novoArq(c.e.id, { nome: "TCC", tipo: "documento", ref: { research: "w1" }, chave: "research:w1" }));
    const tx = await criarArquivo(db, novoArq(c.e.id, { chave: "t1" }));
    if (!st.ok || !rs.ok || !tx.ok) throw new Error();
    return { ...c, db, arts, works, st: st.id, rs: rs.id, tx: tx.id };
  }
  it("editor e leitor leem o artefato do Studio do dono", async () => {
    const { db, e, st } = await comRefs();
    for (const u of ["ed", "le", "dono"]) {
      const r = await conteudoDoArquivo(db, e.id, u, st);
      expect(r).toMatchObject({ ok: true, tipo: "studio", artefato: { id: "art1", kind: "diagram", title: "Suturas", storageRef: "html", meta: { x: 1 } } });
    }
  });
  it("o trabalho da pesquisa vem só para ler: título e seções limpas", async () => {
    const { db, e, rs } = await comRefs();
    expect(await conteudoDoArquivo(db, e.id, "le", rs)).toMatchObject({ ok: true, tipo: "research", trabalho: { id: "w1", titulo: "TCC", secoes: [{ id: "s1", titulo: "Intro", corpo: "Oi" }] } });
  });
  it("estranho, arquivo de outro estudo, arquivo sem ref e id que não existe = nao_existe", async () => {
    const { db, e, st, tx } = await comRefs();
    expect(await conteudoDoArquivo(db, e.id, "estranho", st)).toEqual({ ok: false, motivo: "nao_existe" });
    const outro = await criarEstudo(db, { ownerId: "ed", titulo: "Outro", arvore: ARV });
    expect(await conteudoDoArquivo(db, outro.id, "ed", st)).toEqual({ ok: false, motivo: "nao_existe" });
    expect(await conteudoDoArquivo(db, e.id, "ed", tx)).toEqual({ ok: false, motivo: "nao_existe" });
    expect(await conteudoDoArquivo(db, e.id, "ed", "nao-tem")).toEqual({ ok: false, motivo: "nao_existe" });
  });
  it("apagar o arquivo que aponta pro Studio/Pesquisa tira só a linha do estudo (o artefato e o trabalho ficam)", async () => {
    const { db, e, st, rs, arts, works, arqs } = await comRefs();
    expect(await apagarArquivo(db, e.id, "ed", st)).toEqual({ ok: true });
    expect(await apagarArquivo(db, e.id, "ed", rs)).toEqual({ ok: true });
    expect(arqs.some((a) => a.id === st || a.id === rs)).toBe(false);
    expect(arts.map((a) => a.id)).toEqual(["art1"]);
    expect(works.map((w) => w.id)).toEqual(["w1"]);
  });
  it("o artefato tem que ser de quem o salvou no estudo (ref forjado para o artefato de outra pessoa = nao_existe)", async () => {
    const { db, e, arts, works } = await comRefs();
    arts.push({ id: "alheio", ownerId: "fulano", kind: "image", title: "x", status: "done", storageRef: "png", meta: null });
    works.push({ id: "walheio", userId: "fulano", title: "x", secoes: [] });
    const a = await criarArquivo(db, novoArq(e.id, { autorId: "ed", tipo: "imagem", ref: { studio: "alheio" }, chave: "studio:alheio" }));
    const b = await criarArquivo(db, novoArq(e.id, { autorId: "ed", tipo: "documento", ref: { research: "walheio" }, chave: "research:walheio" }));
    if (!a.ok || !b.ok) throw new Error();
    expect(await conteudoDoArquivo(db, e.id, "dono", a.id)).toEqual({ ok: false, motivo: "nao_existe" });
    expect(await conteudoDoArquivo(db, e.id, "dono", b.id)).toEqual({ ok: false, motivo: "nao_existe" });
  });
});
