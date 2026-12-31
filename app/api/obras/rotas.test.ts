import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sessao = vi.hoisted(() => ({ userId: "u1" as string | null }));
vi.mock("@/src/lib/ratelimit", () => ({ guard: async () => ({ ok: true }) }));
vi.mock("@/lib/agent/transcript", () => ({ resolveUserId: async () => sessao.userId }));
vi.mock("@/src/lib/prisma", () => ({ prisma: { estudo: { findMany: async () => [{ id: "estudo1", titulo: "O sono" }] } } }));

import { apoiosDoChat, chaveDaMemoria, textoDaCitacao } from "@/lib/obras/apanhar";
import { __setObrasParaTeste, registrarApoios } from "@/lib/obras/server";
import { colecaoNaMemoria, criarStore } from "@/lib/obras/store";
import { GET as grafo } from "./grafo/route";
import { DELETE as tirar, GET as estante, PATCH as mudar, POST as por } from "./estante/route";
import { GET as obra } from "./[id]/route";
import { DELETE as memoria } from "./memoria/route";

const URL_BASE = "http://local/api/obras";
const pedir = (caminho: string, metodo = "GET", corpo?: unknown) =>
  new Request(`${URL_BASE}${caminho}`, { method: metodo, ...(corpo ? { body: JSON.stringify(corpo), headers: { "Content-Type": "application/json" } } : {}) });
const LIVRO = { titulo: "Anatomy and Physiology 2e", autores: ["OpenStax"], ano: 2022, idiomas: ["en"], fonte: "openstax", acesso: "pdf_livre", pdfUrl: "https://openstax.org/a.pdf", lerUrl: null, paginaUrl: "https://openstax.org/details/books/anatomy", licenca: "CC BY 4.0" };
const TEXTO = textoDaCitacao("O sono consolida a memória", "Sleep and memory consolidation");

let docs: Record<string, unknown>[];
beforeEach(async () => {
  sessao.userId = "u1";
  docs = [
    { userId: "u1", room: "estudo1", kind: "citacao", text: TEXTO, at: new Date("2026-12-30T10:00:00Z") },
    { userId: "u2", room: "geral", kind: "citacao", text: TEXTO, at: new Date("2026-12-30T10:00:00Z") },
  ];
  __setObrasParaTeste({ store: criarStore({ obras: colecaoNaMemoria(), ligacoes: colecaoNaMemoria(), estante: colecaoNaMemoria() }), gavetas: { docs } });
  await registrarApoios("u1", apoiosDoChat({ evidencia: [{ claim: "O sono consolida a memória", source: { title: "Sleep and memory consolidation", url: "https://doi.org/10.1000/abc", page: 12 } }] }, "estudo1"));
});
afterEach(() => { __setObrasParaTeste(null); vi.unstubAllEnvs(); });

describe("/api/obras — porta de entrada", () => {
  it("sem sessão: 401 em todas; com a chave em 0: 404", async () => {
    sessao.userId = null;
    for (const r of [await grafo(pedir("/grafo")), await estante(pedir("/estante")), await por(pedir("/estante", "POST", { livro: LIVRO })), await memoria(pedir("/memoria?id=abcd", "DELETE"))]) expect(r.status).toBe(401);
    sessao.userId = "u1";
    vi.stubEnv("MEMORIA_OBRAS", "0");
    expect((await grafo(pedir("/grafo"))).status).toBe(404);
    expect((await estante(pedir("/estante"))).status).toBe(404);
  });
});

describe("/api/obras/grafo e /api/obras/[id]", () => {
  it("o grafo é só da pessoa da sessão, com o lobo no nome do estudo dela", async () => {
    const { grafo: g } = await (await grafo(pedir("/grafo"))).json();
    expect(g.neuronios).toHaveLength(1);
    expect(g.livros).toHaveLength(1);
    expect(g.lobos[0].nome).toBe("O sono");
    sessao.userId = "u2";
    const { grafo: g2 } = await (await grafo(pedir("/grafo"))).json();
    expect(g2.livros).toHaveLength(0);
  });
  it("a obra vem com os apoios da pessoa (com a página), sem o id de ninguém; id torto = 400, obra de fora = 404", async () => {
    const { livros } = await (await estante(pedir("/estante"))).json();
    const id = livros[0].id as string;
    const d = await (await obra(pedir(`/${id}`), { params: { id } })).json();
    expect(d.obra.doi).toBe("10.1000/abc");
    expect(d.apoios).toHaveLength(1);
    expect(d.apoios[0].localizador).toEqual({ pagina: 12 });
    expect(JSON.stringify(d.apoios)).not.toContain("userId");
    expect((await obra(pedir("/x"), { params: { id: "x" } })).status).toBe(400);
    expect((await obra(pedir("/0"), { params: { id: "a".repeat(24) } })).status).toBe(404);
    // outra pessoa lê a mesma obra (é pública), mas sem os apoios de u1
    sessao.userId = "u2";
    expect((await (await obra(pedir(`/${id}`), { params: { id } })).json()).apoios).toEqual([]);
  });
});

describe("/api/obras/estante", () => {
  it("guarda um livro da busca em 'Para ler', muda de prateleira e tira", async () => {
    const r = await por(pedir("/estante", "POST", { livro: LIVRO }));
    expect(r.status).toBe(200);
    const { obraId } = await r.json();
    let { livros } = await (await estante(pedir("/estante"))).json();
    expect(livros.find((l: { id: string }) => l.id === obraId)).toMatchObject({ titulo: "Anatomy and Physiology 2e", prateleira: "para_ler", aMao: true });
    expect((await mudar(pedir("/estante", "PATCH", { obraId, prateleira: "lendo", progresso: 0.4 }))).status).toBe(200);
    ({ livros } = await (await estante(pedir("/estante"))).json());
    expect(livros.find((l: { id: string }) => l.id === obraId)).toMatchObject({ prateleira: "lendo", progresso: 0.4 });
    expect(await (await tirar(pedir(`/estante?obraId=${obraId}`, "DELETE"))).json()).toEqual({ ok: true });
    ({ livros } = await (await estante(pedir("/estante"))).json());
    expect(livros.some((l: { id: string }) => l.id === obraId)).toBe(false);
  });
  it("recusa livro sem fonte conhecida, endereço pirata e id torto", async () => {
    expect((await por(pedir("/estante", "POST", { livro: { ...LIVRO, fonte: "outra" } }))).status).toBe(400);
    expect((await por(pedir("/estante", "POST", {}))).status).toBe(400);
    expect((await mudar(pedir("/estante", "PATCH", { obraId: "x" }))).status).toBe(400);
    expect((await mudar(pedir("/estante", "PATCH", { obraId: "b".repeat(24) }))).status).toBe(404);
    expect((await tirar(pedir("/estante?obraId=x", "DELETE"))).status).toBe(400);
  });
});

describe("/api/obras/memoria", () => {
  const id = chaveDaMemoria(TEXTO);
  it("desligar de uma obra: a memória fica, a ligação sai", async () => {
    const { livros } = await (await estante(pedir("/estante"))).json();
    const r = await (await memoria(pedir(`/memoria?id=${id}&obraId=${livros[0].id}`, "DELETE"))).json();
    expect(r).toEqual({ ok: true, ligacoes: 1 });
    const { grafo: g } = await (await grafo(pedir("/grafo"))).json();
    expect(g.neuronios).toHaveLength(1);
    expect(g.neuronios[0].sustento).toBe("solta");
  });
  it("esquecer: a gaveta da pessoa é aposentada e some do grafo; a de outra pessoa com o mesmo texto fica", async () => {
    const r = await (await memoria(pedir(`/memoria?id=${id}`, "DELETE"))).json();
    expect(r).toEqual({ ok: true, gavetas: 1, ligacoes: 1 });
    expect(docs[0].invalidatedAt).toBeInstanceOf(Date);
    expect(docs[1].invalidatedAt).toBeUndefined();
    const { grafo: g } = await (await grafo(pedir("/grafo"))).json();
    expect(g.neuronios).toHaveLength(0);
  });
  it("id torto = 400", async () => {
    expect((await memoria(pedir("/memoria?id=a b", "DELETE"))).status).toBe(400);
    expect((await memoria(pedir(`/memoria?id=${id}&obraId=x`, "DELETE"))).status).toBe(400);
  });
});
