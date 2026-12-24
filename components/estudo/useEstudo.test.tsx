// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act, waitFor, cleanup } from "@testing-library/react";
import { renomearNo } from "@/lib/estudo/arvore";
import type { NoEstudo } from "@/lib/estudo/tipos";
import { useEstudo, AVISO_CONFLITO } from "./useEstudo";

const licao = (id: string, titulo = id): NoEstudo => ({ id, tipo: "licao", titulo, filhos: [] });
const modulo = (filhos: NoEstudo[]): NoEstudo[] => [{ id: "m1", tipo: "modulo", titulo: "M", filhos }];
const estudo = (arvore: NoEstudo[], rev: number) => ({ id: "e1", titulo: "Anatomia", rev, status: "rascunho", arvore, ownerId: "dono" });
const arq = (o: object = {}) => ({ id: "a1", estudoId: "e1", noId: "l1", nome: "resumo.md", tipo: "texto", conteudo: "oi", lang: null, ref: null, origem: "chat", autorId: "ana", autorNome: "Ana", conversaId: null, chave: "k", createdAt: "2026-11-29T12:00:00.000Z", ...o });
const ok = (b: unknown, status = 200) => ({ ok: status < 400, status, json: async () => b }) as Response;

let vis = "visible";
beforeEach(() => {
  vis = "visible";
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => vis });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

/** fetch falso: GET devolve `leitura()`; PUT devolve a próxima resposta da fila */
function servidor(leitura: () => unknown, puts: Response[] = []) {
  const chamadas: { url: string; metodo: string; corpo?: any }[] = [];
  const f = vi.spyOn(globalThis, "fetch").mockImplementation(async (u: any, init?: any) => {
    const metodo = init?.method ?? "GET";
    chamadas.push({ url: String(u), metodo, corpo: init?.body ? JSON.parse(init.body) : undefined });
    if (metodo === "GET") return ok(leitura());
    if (metodo === "PUT") return puts.shift() ?? ok({ ok: true, rev: 99 });
    return ok({ ok: true });
  });
  return { f, chamadas, puts: () => chamadas.filter((c) => c.metodo === "PUT"), gets: () => chamadas.filter((c) => c.metodo === "GET") };
}

describe("useEstudo", () => {
  it("abre com GET e traz a árvore, os arquivos (com autor e data) e o papel", async () => {
    const s = servidor(() => ({ estudo: estudo(modulo([licao("l1")]), 1), arquivos: [arq()], papel: "editor", eu: "eu1" }));
    const { result } = renderHook(() => useEstudo("e1"));
    await waitFor(() => expect(result.current.carregando).toBe(false));
    expect(s.gets()[0].url).toBe("/api/estudo/e1");
    expect(result.current.estudo).toMatchObject({ id: "e1", titulo: "Anatomia", rev: 1 });
    expect(result.current.estudo!.arvore[0].filhos[0].id).toBe("l1");
    expect(result.current.arquivos[0]).toMatchObject({ id: "a1", noId: "l1", autorNome: "Ana", autorId: "ana", criadoEm: Date.parse("2026-11-29T12:00:00.000Z") });
    expect(result.current.papel).toBe("editor");
    expect(result.current.eu).toBe("eu1");
  });

  it("estudo que não existe (ou sem acesso) = erro, sem árvore", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(ok({ error: "Not found" }, 404));
    const { result } = renderHook(() => useEstudo("e1"));
    await waitFor(() => expect(result.current.carregando).toBe(false));
    expect(result.current.erro).toBe("nao_existe");
    expect(result.current.estudo).toBeNull();
  });

  it("salvarArvore é otimista: aplica na hora e grava com o rev", async () => {
    let solta!: (r: Response) => void;
    const s = servidor(() => ({ estudo: estudo(modulo([licao("l1")]), 4), arquivos: [], papel: "dono" }), [new Promise<Response>((r) => { solta = r; }) as any]);
    const { result } = renderHook(() => useEstudo("e1"));
    await waitFor(() => expect(result.current.estudo).not.toBeNull());
    let p!: Promise<boolean>;
    act(() => { p = result.current.salvarArvore((a) => renomearNo(a, "l1", "Crânio")); });
    await waitFor(() => expect(result.current.estudo!.arvore[0].filhos[0].titulo).toBe("Crânio"));
    await waitFor(() => expect(s.puts()).toHaveLength(1));
    expect(s.puts()[0].corpo.rev).toBe(4);
    solta(ok({ ok: true, rev: 5 }));
    await act(async () => { expect(await p).toBe(true); });
    expect(result.current.estudo!.rev).toBe(5);
  });

  it("409: troca pela árvore atual do servidor e reaplica a MESMA mudança uma vez", async () => {
    const atual = { arvore: modulo([licao("l1"), licao("l2", "Feita por outra pessoa")]), rev: 7 };
    const s = servidor(() => ({ estudo: estudo(modulo([licao("l1")]), 6), arquivos: [], papel: "dono" }), [
      ok({ error: "Conflito", atual }, 409),
      ok({ ok: true, rev: 8 }),
    ]);
    const { result } = renderHook(() => useEstudo("e1"));
    await waitFor(() => expect(result.current.estudo).not.toBeNull());
    await act(async () => { expect(await result.current.salvarArvore((a) => renomearNo(a, "l1", "Crânio"))).toBe(true); });
    const [p1, p2] = s.puts();
    expect(p1.corpo.rev).toBe(6);
    expect(p2.corpo.rev).toBe(7);
    expect(p2.corpo.arvore[0].filhos.map((n: NoEstudo) => n.titulo)).toEqual(["Crânio", "Feita por outra pessoa"]);
    expect(result.current.estudo!.rev).toBe(8);
    expect(result.current.estudo!.arvore[0].filhos.map((n) => n.titulo)).toEqual(["Crânio", "Feita por outra pessoa"]);
    expect(result.current.aviso).toBeNull();
  });

  it("2º 409 seguido: recarrega do servidor e avisa", async () => {
    let leituras = 0;
    const s = servidor(() => (++leituras === 1
      ? { estudo: estudo(modulo([licao("l1")]), 1), arquivos: [], papel: "dono" }
      : { estudo: estudo(modulo([licao("l1", "Do servidor")]), 9), arquivos: [], papel: "dono" }), [
      ok({ error: "Conflito", atual: { arvore: modulo([licao("l1")]), rev: 2 } }, 409),
      ok({ error: "Conflito", atual: { arvore: modulo([licao("l1")]), rev: 3 } }, 409),
    ]);
    const { result } = renderHook(() => useEstudo("e1"));
    await waitFor(() => expect(result.current.estudo).not.toBeNull());
    await act(async () => { expect(await result.current.salvarArvore((a) => renomearNo(a, "l1", "Crânio"))).toBe(false); });
    expect(s.puts()).toHaveLength(2);
    expect(s.gets().length).toBeGreaterThanOrEqual(2);
    expect(result.current.aviso).toBe(AVISO_CONFLITO);
    expect(AVISO_CONFLITO).toBe("Outra pessoa mudou a árvore; recarreguei.");
    expect(result.current.estudo).toMatchObject({ rev: 9 });
    expect(result.current.estudo!.arvore[0].filhos[0].titulo).toBe("Do servidor");
  });

  it("relê a cada intervalo só com a aba visível, e na volta do foco; para ao desmontar", async () => {
    const s = servidor(() => ({ estudo: estudo(modulo([licao("l1")]), 1), arquivos: [], papel: "dono" }));
    const { result, unmount } = renderHook(() => useEstudo("e1", { intervalo: 30 }));
    await waitFor(() => expect(result.current.estudo).not.toBeNull());
    await waitFor(() => expect(s.gets().length).toBeGreaterThanOrEqual(3));
    vis = "hidden";
    await new Promise((r) => setTimeout(r, 40));
    const escondida = s.gets().length;
    await new Promise((r) => setTimeout(r, 120));
    expect(s.gets().length).toBe(escondida);
    act(() => { window.dispatchEvent(new Event("focus")); });
    await waitFor(() => expect(s.gets().length).toBe(escondida + 1));
    vis = "visible";
    unmount();
    const fim = s.gets().length;
    await new Promise((r) => setTimeout(r, 120));
    expect(s.gets().length).toBe(fim);
  });

  it("mover, renomear e apagar arquivo: na hora na tela e pela rota de arquivos", async () => {
    const s = servidor(() => ({ estudo: estudo(modulo([licao("l1"), licao("l2")]), 1), arquivos: [arq()], papel: "dono" }));
    s.f.mockImplementation(async (u: any, init?: any) => {
      const metodo = init?.method ?? "GET";
      s.chamadas.push({ url: String(u), metodo, corpo: init?.body ? JSON.parse(init.body) : undefined });
      if (metodo === "PATCH" && JSON.parse(init.body).nome) return ok({ ok: true, nome: "novo-2.md" });
      if (metodo === "GET") return ok({ estudo: estudo(modulo([licao("l1"), licao("l2")]), 1), arquivos: [arq()], papel: "dono" });
      return ok({ ok: true });
    });
    const { result } = renderHook(() => useEstudo("e1", { intervalo: 0 }));
    await waitFor(() => expect(result.current.arquivos).toHaveLength(1));
    await act(async () => { await result.current.moverArquivo("a1", "l2"); });
    expect(result.current.arquivos[0].noId).toBe("l2");
    await act(async () => { await result.current.renomearArquivo("a1", "novo.md"); });
    expect(result.current.arquivos[0].nome).toBe("novo-2.md");
    await act(async () => { await result.current.apagarArquivo("a1"); });
    expect(result.current.arquivos).toHaveLength(0);
    const rotas = s.chamadas.filter((c) => c.metodo !== "GET").map((c) => [c.metodo, c.url, c.corpo]);
    expect(rotas).toEqual([
      ["PATCH", "/api/estudo/e1/arquivos", { arquivoId: "a1", noId: "l2" }],
      ["PATCH", "/api/estudo/e1/arquivos", { arquivoId: "a1", nome: "novo.md" }],
      ["DELETE", "/api/estudo/e1/arquivos?arquivoId=a1", undefined],
    ]);
  });

  it("ref do servidor traz o kind do Studio", async () => {
    servidor(() => ({ estudo: estudo(modulo([licao("l1")]), 1), arquivos: [arq({ tipo: "documento", ref: { studio: "x1", kind: "faq" } })], papel: "dono" }));
    const { result } = renderHook(() => useEstudo("e1", { intervalo: 0 }));
    await waitFor(() => expect(result.current.arquivos).toHaveLength(1));
    expect(result.current.arquivos[0].ref).toEqual({ studio: "x1", kind: "faq" });
  });

  it("o visual do gerador chega com o lugar dele na lição, sem Studio, e continua sendo da IA", async () => {
    const ref = { kind: "anatomia", trecho: "a valva mitral separa", perguntas: ["O que ela impede?"] };
    servidor(() => ({ estudo: estudo(modulo([licao("l1")]), 1), arquivos: [arq({ tipo: "imagem", origem: "ia", ref: { ...ref, lixo: 1 } })], papel: "dono" }));
    const { result } = renderHook(() => useEstudo("e1", { intervalo: 0 }));
    await waitFor(() => expect(result.current.arquivos).toHaveLength(1));
    expect(result.current.arquivos[0]).toMatchObject({ origem: "ia" });
    expect(result.current.arquivos[0].ref).toEqual(ref);
  });

  it("trocar de estudo: leitura atrasada do anterior é ignorada e a próxima gravação vai pro estudo novo", async () => {
    let soltaVelha!: (r: Response) => void;
    let leiturasE1 = 0;
    const chamadas: { url: string; metodo: string; corpo?: any }[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (u: any, init?: any) => {
      const url = String(u), metodo = init?.method ?? "GET";
      chamadas.push({ url, metodo, corpo: init?.body ? JSON.parse(init.body) : undefined });
      if (metodo === "PUT") return ok({ ok: true, rev: 8 });
      if (url === "/api/estudo/e1") {
        if (++leiturasE1 === 1) return ok({ estudo: estudo(modulo([licao("l1", "Do e1")]), 3), arquivos: [arq()], papel: "dono" });
        return new Promise<Response>((r) => { soltaVelha = r; });
      }
      return ok({ estudo: { ...estudo([{ id: "q1", tipo: "modulo", titulo: "Q", filhos: [licao("k1", "Do e2")] }], 7), id: "e2" }, arquivos: [], papel: "dono" });
    });
    const { result, rerender } = renderHook(({ id }) => useEstudo(id, { intervalo: 0 }), { initialProps: { id: "e1" } });
    await waitFor(() => expect(result.current.estudo?.rev).toBe(3));
    act(() => { window.dispatchEvent(new Event("focus")); }); // leitura do e1 fica no ar
    await waitFor(() => expect(leiturasE1).toBe(2));
    rerender({ id: "e2" });
    await waitFor(() => expect(result.current.estudo?.id).toBe("e2"));
    expect(result.current.arquivos).toEqual([]);
    await act(async () => { soltaVelha(ok({ estudo: estudo(modulo([licao("l1", "VELHO")]), 99), arquivos: [arq()], papel: "dono" })); await new Promise((r) => setTimeout(r, 10)); });
    expect(result.current.estudo).toMatchObject({ id: "e2", rev: 7 });
    await act(async () => { await result.current.salvarArvore((a) => renomearNo(a, "k1", "Luz")); });
    const put = chamadas.find((c) => c.metodo === "PUT")!;
    expect(put.url).toBe("/api/estudo/e2");
    expect(put.corpo.rev).toBe(7);
    expect(put.corpo.arvore[0].id).toBe("q1");
    expect(put.corpo.arvore[0].filhos[0].titulo).toBe("Luz");
  });
  it("renomearEstudo: PUT { titulo } e o título muda na hora; apagarEstudo: DELETE", async () => {
    const s = servidor(() => ({ estudo: estudo(modulo([licao("l1")]), 1), arquivos: [], papel: "dono", eu: "eu1" }), [ok({ ok: true, titulo: "Crânio" })]);
    const { result } = renderHook(() => useEstudo("e1", { intervalo: 0 }));
    await waitFor(() => expect(result.current.carregando).toBe(false));
    let r: boolean | undefined;
    await act(async () => { r = await result.current.renomearEstudo!("Crânio"); });
    expect(r).toBe(true);
    expect(s.puts()[0]).toMatchObject({ url: "/api/estudo/e1", corpo: { titulo: "Crânio" } });
    expect(result.current.estudo!.titulo).toBe("Crânio");
    await act(async () => { r = await result.current.apagarEstudo!(); });
    expect(r).toBe(true);
    expect(s.chamadas.find((c) => c.metodo === "DELETE")?.url).toBe("/api/estudo/e1");
  });
  it("renomearEstudo que o servidor recusa: volta o título do servidor", async () => {
    servidor(() => ({ estudo: estudo(modulo([licao("l1")]), 1), arquivos: [], papel: "editor", eu: "eu1" }), [ok({ error: "x" }, 403)]);
    const { result } = renderHook(() => useEstudo("e1", { intervalo: 0 }));
    await waitFor(() => expect(result.current.carregando).toBe(false));
    let r: boolean | undefined;
    await act(async () => { r = await result.current.renomearEstudo!("Outro"); });
    expect(r).toBe(false);
    expect(result.current.estudo!.titulo).toBe("Anatomia");
  });

  describe("revisar e publicar (peça 2)", () => {
    /** fetch falso por rota: GET do estudo, POST/DELETE da revisão e da publicação */
    function rotas(leitura: () => unknown, respostas: Record<string, Response[]>) {
      const chamadas: { url: string; metodo: string; corpo?: any }[] = [];
      vi.spyOn(globalThis, "fetch").mockImplementation(async (u: any, init?: any) => {
        const metodo = init?.method ?? "GET";
        chamadas.push({ url: String(u), metodo, corpo: init?.body ? JSON.parse(init.body) : undefined });
        if (metodo === "GET" && String(u) === "/api/estudo/e1") return ok(leitura());
        return respostas[`${metodo} ${u}`]?.shift() ?? ok({}, 500);
      });
      return chamadas;
    }
    const ajustar: NoEstudo = { ...licao("l1", "Crânio"), revisao: "ajustar", problemas: [{ arquivoId: "a1", texto: "faltou o osso X" }, { texto: "sem fonte" }] };

    it("traz academico, curso e a lição ajustar com os problemas (sem o curso: false/null)", async () => {
      rotas(() => ({ estudo: estudo(modulo([ajustar, { ...licao("l2"), revisao: "agentes" }]), 1), arquivos: [arq()], papel: "dono", eu: "eu1", academico: true, curso: { slug: "anatomia-x", versao: 2, status: "publicado" } }), {});
      const { result } = renderHook(() => useEstudo("e1", { intervalo: 0 }));
      await waitFor(() => expect(result.current.carregando).toBe(false));
      const [l1, l2] = result.current.estudo!.arvore[0].filhos;
      expect(l1).toMatchObject({ revisao: "ajustar", problemas: [{ arquivoId: "a1", texto: "faltou o osso X" }, { texto: "sem fonte" }] });
      expect(l2.revisao).toBe("agentes");
      expect(result.current.academico).toBe(true);
      expect(result.current.curso).toEqual({ slug: "anatomia-x", versao: 2, status: "publicado" });
      cleanup(); vi.restoreAllMocks();
      rotas(() => ({ estudo: estudo(modulo([licao("l1")]), 1), arquivos: [], papel: "dono", eu: "eu1" }), {});
      const b = renderHook(() => useEstudo("e1", { intervalo: 0 }));
      await waitFor(() => expect(b.result.current.carregando).toBe(false));
      expect(b.result.current.academico).toBe(false);
      expect(b.result.current.curso).toBeNull();
    });

    it("revisar: POST { academico, noId } e relê o estudo; falha = null", async () => {
      const chamadas = rotas(() => ({ estudo: estudo(modulo([licao("l1")]), 1), arquivos: [arq()], papel: "dono", eu: "eu1", academico: false, curso: null }), {
        "POST /api/estudo/e1/revisao": [ok({ licoes: [{ noId: "l1", revisao: "agentes" }], limite: true }), ok({ error: "x" }, 429)],
      });
      const { result } = renderHook(() => useEstudo("e1", { intervalo: 0 }));
      await waitFor(() => expect(result.current.carregando).toBe(false));
      const antes = chamadas.filter((c) => c.metodo === "GET").length;
      let r: unknown;
      await act(async () => { r = await result.current.revisar!(true, "l1"); });
      expect(r).toEqual({ licoes: [{ noId: "l1", revisao: "agentes" }], limite: true });
      expect(chamadas.find((c) => c.metodo === "POST")?.corpo).toEqual({ academico: true, noId: "l1" });
      expect(chamadas.filter((c) => c.metodo === "GET").length).toBe(antes + 1);
      await act(async () => { r = await result.current.revisar!(false, "l1"); });
      expect(r).toBeNull();
    });

    it("publicar: 201 → slug e versão (e relê); 409 → o código; retirar: DELETE", async () => {
      const chamadas = rotas(() => ({ estudo: estudo(modulo([licao("l1")]), 1), arquivos: [], papel: "dono", eu: "eu1", academico: false, curso: null }), {
        "POST /api/estudo/e1/publicar": [ok({ slug: "anatomia-x", versao: 1 }, 201), ok({ code: "mudou" }, 409), ok({ error: "x" }, 400)],
        "DELETE /api/estudo/e1/publicar": [ok({ ok: true })],
      });
      const { result } = renderHook(() => useEstudo("e1", { intervalo: 0 }));
      await waitFor(() => expect(result.current.carregando).toBe(false));
      const e = { titulo: "Anatomia", resumo: "Ossos.", precoUsd: 14 };
      let r: unknown;
      await act(async () => { r = await result.current.publicar!(e); });
      expect(r).toEqual({ ok: true, slug: "anatomia-x", versao: 1 });
      expect(chamadas.find((c) => c.metodo === "POST")?.corpo).toEqual(e);
      await act(async () => { r = await result.current.publicar!(e); });
      expect(r).toEqual({ ok: false, code: "mudou" });
      await act(async () => { r = await result.current.publicar!(e); });
      expect(r).toEqual({ ok: false, code: "invalido" });
      await act(async () => { r = await result.current.retirar!(); });
      expect(r).toBe(true);
      expect(chamadas.some((c) => c.metodo === "DELETE" && c.url === "/api/estudo/e1/publicar")).toBe(true);
    });

    it("publicar: 409 arquivo traz o nome; 500 falha_copia traz o código", async () => {
      rotas(() => ({ estudo: estudo(modulo([licao("l1")]), 1), arquivos: [], papel: "dono", eu: "eu1", academico: false, curso: null }), {
        "POST /api/estudo/e1/publicar": [ok({ code: "arquivo", nome: "figura.png" }, 409), ok({ code: "falha_copia" }, 500), ok({}, 500)],
      });
      const { result } = renderHook(() => useEstudo("e1", { intervalo: 0 }));
      await waitFor(() => expect(result.current.carregando).toBe(false));
      const e = { titulo: "Anatomia", resumo: "Ossos.", precoUsd: 14 };
      let r: unknown;
      await act(async () => { r = await result.current.publicar!(e); });
      expect(r).toEqual({ ok: false, code: "arquivo", nome: "figura.png" });
      await act(async () => { r = await result.current.publicar!(e); });
      expect(r).toEqual({ ok: false, code: "falha_copia" });
      await act(async () => { r = await result.current.publicar!(e); });
      expect(r).toEqual({ ok: false, code: "falha" });
    });
  });
});

describe("useEstudo — #926: o meu progresso", () => {
  it("traz as feitas e marcar é otimista: grava em /progresso e fica com o que o servidor devolveu", async () => {
    const s = servidor(() => ({ estudo: estudo(modulo([licao("l1"), licao("l2")]), 1), arquivos: [], papel: "leitor", eu: "eu1", feitas: ["l1", 3] }));
    // o POST fica PRESO até soltarmos: o ✓ tem que aparecer antes da resposta (otimista de verdade)
    let solta!: (r: Response) => void;
    s.f.mockImplementation(async (u: any, init?: any) => {
      const metodo = init?.method ?? "GET";
      s.chamadas.push({ url: String(u), metodo, corpo: init?.body ? JSON.parse(init.body) : undefined });
      if (metodo === "POST") return new Promise<Response>((r) => { solta = r; });
      return ok({ estudo: estudo(modulo([licao("l1"), licao("l2")]), 1), arquivos: [], papel: "leitor", eu: "eu1", feitas: ["l1"] });
    });
    const { result } = renderHook(() => useEstudo("e1"));
    await waitFor(() => expect(result.current.feitas).toEqual(["l1"]));
    let p!: Promise<boolean>;
    act(() => { p = result.current.marcarLicao!("l2", true); });
    expect(result.current.feitas).toEqual(["l1", "l2"]);
    await waitFor(() => expect(s.chamadas.find((c) => c.metodo === "POST")).toMatchObject({ url: "/api/estudo/e1/progresso", corpo: { licaoId: "l2", feito: true } }));
    // o servidor devolve a lista dele (aqui, com uma lição a mais): é ela que fica
    solta(ok({ ok: true, feitas: ["l1", "l2", "l3"] }));
    await act(async () => { expect(await p).toBe(true); });
    expect(result.current.feitas).toEqual(["l1", "l2", "l3"]);
  });

  it("duas marcações seguidas: vão uma de cada vez e a falha da 1ª não apaga a 2ª", async () => {
    const soltas: ((r: Response) => void)[] = [];
    const s = servidor(() => ({ estudo: estudo(modulo([licao("l1"), licao("l2")]), 1), arquivos: [], papel: "dono", eu: "eu1", feitas: [] }));
    s.f.mockImplementation(async (u: any, init?: any) => {
      const metodo = init?.method ?? "GET";
      s.chamadas.push({ url: String(u), metodo, corpo: init?.body ? JSON.parse(init.body) : undefined });
      if (metodo === "POST") return new Promise<Response>((r) => { soltas.push(r); });
      return ok({ estudo: estudo(modulo([licao("l1"), licao("l2")]), 1), arquivos: [], papel: "dono", eu: "eu1", feitas: [] });
    });
    const { result } = renderHook(() => useEstudo("e1"));
    await waitFor(() => expect(result.current.carregando).toBe(false));
    let p1!: Promise<boolean>, p2!: Promise<boolean>;
    act(() => { p1 = result.current.marcarLicao!("l1", true); });
    act(() => { p2 = result.current.marcarLicao!("l2", true); });
    expect(result.current.feitas).toEqual(["l1", "l2"]);
    await waitFor(() => expect(soltas).toHaveLength(1)); // a 2ª espera a 1ª
    soltas[0](ok({ error: "x" }, 500));
    await act(async () => { expect(await p1).toBe(false); });
    expect(result.current.feitas).toEqual(["l2"]); // desfez só a l1
    await waitFor(() => expect(soltas).toHaveLength(2));
    soltas[1](ok({ ok: true, feitas: ["l2"] }));
    await act(async () => { expect(await p2).toBe(true); });
    expect(result.current.feitas).toEqual(["l2"]);
  });

  it("o servidor falhou: volta como estava e avisa", async () => {
    const s = servidor(() => ({ estudo: estudo(modulo([licao("l1")]), 1), arquivos: [], papel: "editor", eu: "eu1", feitas: [] }));
    s.f.mockImplementation(async (_u: any, init?: any) => ((init?.method ?? "GET") === "POST" ? ok({ error: "x" }, 500) : ok({ estudo: estudo(modulo([licao("l1")]), 1), arquivos: [], papel: "editor", eu: "eu1", feitas: [] })));
    const { result } = renderHook(() => useEstudo("e1"));
    await waitFor(() => expect(result.current.carregando).toBe(false));
    let r = true;
    await act(async () => { r = await result.current.marcarLicao!("l1", true); });
    expect(r).toBe(false);
    expect(result.current.feitas).toEqual([]);
    expect(result.current.aviso).toBe("Não consegui guardar o seu progresso agora. Tente de novo.");
  });

  it("o resultado aparece na hora e vai para a conta num lote só; o que o servidor tinha é lido junto", async () => {
    const guardado = { l1: { vistos: 4, total: 8, seg: 60, resp: { ab: 1 } } };
    const s = servidor(() => ({ estudo: estudo(modulo([licao("l1")]), 1), arquivos: [], papel: "leitor", eu: "eu1", feitas: [], resultados: guardado }));
    const { result, unmount } = renderHook(() => useEstudo("e1"));
    await waitFor(() => expect(result.current.resultados).toEqual(guardado));
    act(() => { result.current.anotar!("l1", { vistos: 5, total: 8 }); result.current.anotar!("l1", { seg: 75 }); });
    expect(result.current.resultados!.l1).toEqual({ vistos: 5, total: 8, seg: 75, resp: { ab: 1 } });
    const posts = () => s.chamadas.filter((c) => c.metodo === "POST");
    expect(posts()).toHaveLength(0);
    unmount(); // fechou a sala antes do lote: grava ao sair
    expect(posts()).toEqual([{ url: "/api/estudo/e1/progresso", metodo: "POST", corpo: { licaoId: "l1", resultado: { vistos: 5, total: 8, seg: 75, resp: { ab: 1 } } } }]);
  });
});
