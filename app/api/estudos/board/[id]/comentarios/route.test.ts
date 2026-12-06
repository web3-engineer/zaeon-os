/** fórum de estudos: comentários, vídeos (que aprendem), fixar e "Perguntar à IA" — as rotas com o banco de mentira */
import { beforeEach, describe, expect, it, vi } from "vitest";

const B = "b".repeat(24), DONO = "a".repeat(24), ED = "c".repeat(24), LE = "d".repeat(24), FORA = "e".repeat(24);
const m = vi.hoisted(() => ({
  userId: "" as string, flag: "1", triggers: [] as any[], coments: [] as any[], videos: [] as any[], seq: 0,
  cards: [] as any[], busca: [] as { id: string; titulo: string }[], buscas: [] as string[], patches: [] as any[], ia: "Resposta da IA" as string | Error,
}));
const papel = (u: string) => (u === DONO ? "dono" : u === ED ? "editor" : u === LE ? "leitor" : null);
vi.mock("@/lib/estudos/rota", () => ({
  entrarNoBoard: async () => ({ userId: m.userId }),
  falhaBoard: (motivo: string) => new Response(JSON.stringify({ error: motivo }), { status: { not_found: 404, forbidden: 403, invalid: 400, conflict: 409, limite: 400 }[motivo] ?? 400 }),
}));
vi.mock("@/lib/collab/realtime", () => ({ triggerSafe: async (...a: any[]) => { m.triggers.push(a); } }));
vi.mock("@/lib/estudos/board-server", () => ({
  canalBoard: (id: string) => `presence-estudos-${id}`,
  boardDoUsuario: async (id: string, u: string) => (id === B && papel(u) ? { id, titulo: "t", rev: 1, papel: papel(u), donoId: DONO, cards: m.cards, updatedAt: new Date() } : null),
  patchBoardEstudos: async (id: string, u: string, ops: any) => {
    if (papel(u) !== "dono" && papel(u) !== "editor") return { ok: false, motivo: "forbidden" };
    m.patches.push(ops); m.cards = [...m.cards, ...ops.upsert]; return { ok: true, board: { id, cards: m.cards, rev: 2, papel: papel(u) } };
  },
}));
vi.mock("@/lib/search/videos", () => ({
  buscaDeVideoConfigurada: () => true,
  buscarVideos: async (q: string) => { m.buscas.push(q); return m.busca; },
}));
vi.mock("@/lib/scholar/gemini", () => ({ geminiJson: async (_s: string, u: string) => { if (u.includes("recusou")) return { busca: "busca reescrita" }; if (m.ia instanceof Error) throw m.ia; return { resposta: m.ia }; } }));
const novoId = () => (++m.seq).toString(16).padStart(24, "0");
vi.mock("@/src/lib/prisma", () => ({
  prisma: {
    user: { findMany: async () => [{ id: DONO, name: "Don", image: null }, { id: LE, name: "Giulia", image: null }] },
    cartolinaComentario: {
      create: async ({ data }: any) => { const r = { id: novoId(), createdAt: new Date(Date.UTC(2026, 11, 6, 10, m.seq)), parentId: null, ...data }; m.coments.push(r); return r; },
      findMany: async ({ where }: any) => m.coments.filter((c) => c.cardId === where.cardId).slice().reverse(),
      findFirst: async ({ where }: any) => m.coments.find((c) => c.id === where.id) ?? null,
      groupBy: async () => Object.entries(m.coments.reduce((a: any, c: any) => ({ ...a, [c.cardId]: (a[c.cardId] ?? 0) + 1 }), {})).map(([cardId, n]) => ({ cardId, _count: { _all: n } })),
      deleteMany: async ({ where }: any) => { const ids = new Set(where.OR.map((o: any) => o.id ?? o.parentId)); m.coments = m.coments.filter((c) => !ids.has(c.id) && !ids.has(c.parentId)); return { count: 1 }; },
    },
    videoSugerido: {
      findMany: async ({ where, orderBy }: any) => { const r = m.videos.filter((v) => v.cardId === where.cardId && v.userId === where.userId); return orderBy.createdAt === "desc" ? r.slice().reverse() : r; },
      findFirst: async ({ where }: any) => m.videos.find((v) => v.id === where.id && v.userId === where.userId) ?? null,
      create: async ({ data }: any) => { const r = { id: novoId(), createdAt: new Date(Date.UTC(2026, 11, 6, 11, m.seq)), motivo: null, ...data }; m.videos.push(r); return r; },
      updateMany: async ({ where, data }: any) => { for (const v of m.videos) if (v.id === where.id) Object.assign(v, data); return { count: 1 }; },
    },
  },
}));

import { GET as lerComent, POST as comentar } from "./route";
import { DELETE as apagarComent } from "./[cid]/route";
import { GET as lerVideos, POST as pedirVideo } from "../videos/route";
import { POST as fixar } from "../videos/[vid]/fixar/route";
import { POST as gerar } from "../gerar/route";

const ctx = { params: { id: B } };
const post = (b: unknown) => new Request("http://x", { method: "POST", body: JSON.stringify(b) });
const get = (q: string) => new Request(`http://x/?${q}`);
const tema = { id: "t1", tipo: "nota", x: 0, y: 0, w: 260, titulo: "Fotossíntese", em: 1 };

beforeEach(() => {
  process.env.FORUM_ESTUDOS = "1";
  Object.assign(m, { userId: DONO, triggers: [], coments: [], videos: [], seq: 0, cards: [tema], busca: [{ id: "aaaaaaaaaaa", titulo: "A" }, { id: "bbbbbbbbbbb", titulo: "B" }], buscas: [], patches: [], ia: "Resposta da IA" });
});

describe("flag", () => {
  it("desligada: as rotas novas dão 404", async () => {
    process.env.FORUM_ESTUDOS = "0";
    expect((await comentar(post({ cardId: "t1", texto: "oi" }), ctx)).status).toBe(404);
    expect((await pedirVideo(post({ cardId: "t1" }), ctx)).status).toBe(404);
    expect((await gerar(post({ cardId: "t1", acao: "conversa", pergunta: "e aí?" }), ctx)).status).toBe(400);
  });
});

describe("comentários", () => {
  it("o leitor comenta, o board é avisado e a lista vem em ordem de hora", async () => {
    m.userId = LE;
    expect((await comentar(post({ cardId: "t1", texto: "  primeiro  " }), ctx)).status).toBe(201);
    expect(m.triggers[0]).toEqual([`presence-estudos-${B}`, "comentario", { cardId: "t1" }]);
    await comentar(post({ cardId: "t1", texto: "segundo" }), ctx);
    const j = await (await lerComent(get("cardId=t1"), ctx)).json();
    expect(j.comentarios.map((c: any) => [c.texto, c.nome])).toEqual([["primeiro", "Giulia"], ["segundo", "Giulia"]]);
    expect((await (await lerComent(get("contagem=1"), ctx)).json()).contagem).toEqual({ t1: 2 });
  });
  it("recusa card que não existe, texto vazio e quem não está no board", async () => {
    expect((await comentar(post({ cardId: "zz", texto: "oi" }), ctx)).status).toBe(400);
    expect((await comentar(post({ cardId: "t1", texto: "   " }), ctx)).status).toBe(400);
    m.userId = FORA;
    expect((await comentar(post({ cardId: "t1", texto: "oi" }), ctx)).status).toBe(404);
  });
  it("resposta de resposta pendura na raiz", async () => {
    await comentar(post({ cardId: "t1", texto: "raiz" }), ctx);
    const raiz = m.coments[0].id;
    await comentar(post({ cardId: "t1", texto: "r1", parentId: raiz }), ctx);
    await comentar(post({ cardId: "t1", texto: "r2", parentId: m.coments[1].id }), ctx);
    expect(m.coments[2].parentId).toBe(raiz);
  });
  it("apagar: só quem escreveu ou o dono do board", async () => {
    m.userId = LE; await comentar(post({ cardId: "t1", texto: "meu" }), ctx);
    const id = m.coments[0].id, del = (u: string) => { m.userId = u; return apagarComent(new Request("http://x", { method: "DELETE" }), { params: { id: B, cid: id } }); };
    expect((await del(ED)).status).toBe(403);
    expect((await del(DONO)).status).toBe(200);
    expect(m.coments).toEqual([]);
  });
});

describe("vídeos que aprendem", () => {
  it("o 1º pedido sugere; pedir outro recusa o anterior com o motivo e a busca leva o motivo", async () => {
    m.userId = LE;
    const v1 = (await (await pedirVideo(post({ cardId: "t1" }), ctx)).json()).video;
    expect(v1).toMatchObject({ id: "aaaaaaaaaaa", status: "sugerido" });
    expect(m.buscas[0]).toContain("Fotossíntese");
    const v2 = (await (await pedirVideo(post({ cardId: "t1", motivo: "mais curto" }), ctx)).json()).video;
    expect(v2.id).toBe("bbbbbbbbbbb");
    expect(m.buscas[1]).toBe("busca reescrita");
    const lista = (await (await lerVideos(get("cardId=t1"), ctx)).json()).videos;
    expect(lista.map((v: any) => [v.id, v.status, v.motivo])).toEqual([["bbbbbbbbbbb", "sugerido", undefined], ["aaaaaaaaaaa", "recusado", "mais curto"]]);
  });
  it("sem vídeo novo: 404 sem_video, nunca repete", async () => {
    m.busca = [{ id: "aaaaaaaaaaa", titulo: "A" }];
    await pedirVideo(post({ cardId: "t1" }), ctx);
    const r = await pedirVideo(post({ cardId: "t1", motivo: "" }), ctx);
    expect(r.status).toBe(404);
    expect((await r.json()).motivo).toBe("sem_video");
  });
  it("o histórico é de cada pessoa: o que um viu, o outro ainda recebe", async () => {
    m.busca = [{ id: "aaaaaaaaaaa", titulo: "A" }];
    await pedirVideo(post({ cardId: "t1" }), ctx);
    m.userId = LE;
    expect((await pedirVideo(post({ cardId: "t1" }), ctx)).status).toBe(201);
    expect((await (await lerVideos(get("cardId=t1"), ctx)).json()).videos).toHaveLength(1);
  });
  it("fixar: leitor não; editor cria o card de vídeo filho do tema", async () => {
    m.userId = LE; await pedirVideo(post({ cardId: "t1" }), ctx);
    expect((await fixar(post({}), { params: { id: B, vid: m.videos[0].id } })).status).toBe(403);
    m.userId = ED; await pedirVideo(post({ cardId: "t1" }), ctx);
    const vid = m.videos[1].id;
    expect((await fixar(post({}), { params: { id: B, vid } })).status).toBe(200);
    expect(m.patches[0].upsert[0]).toMatchObject({ tipo: "video", pai: "t1", video: { id: "aaaaaaaaaaa" } });
    expect(m.videos[1].status).toBe("fixado");
  });
});

describe("Perguntar à IA", () => {
  it("editor: a resposta vira um subcard de pergunta no tema", async () => {
    m.userId = ED;
    const r = await gerar(post({ cardId: "t1", acao: "conversa", pergunta: "Como a luz entra?" }), ctx);
    expect(r.status).toBe(200);
    expect(m.patches[0].upsert[0]).toMatchObject({ tipo: "pergunta", pai: "t1", titulo: "Como a luz entra?", corpo: "Resposta da IA" });
    expect(typeof m.patches[0].upsert[0].em).toBe("number");
  });
  it("leitor não pergunta; pergunta vazia é recusada; IA falhou = 502", async () => {
    m.userId = LE;
    expect((await gerar(post({ cardId: "t1", acao: "conversa", pergunta: "oi?" }), ctx)).status).toBe(403);
    m.userId = ED;
    expect((await gerar(post({ cardId: "t1", acao: "conversa", pergunta: " " }), ctx)).status).toBe(400);
    m.ia = new Error("caiu");
    expect((await gerar(post({ cardId: "t1", acao: "conversa", pergunta: "oi?" }), ctx)).status).toBe(502);
  });
});
