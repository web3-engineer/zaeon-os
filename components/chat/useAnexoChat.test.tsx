// @vitest-environment jsdom
/**
 * O que este arquivo trava: um .txt/.md anexado ao chat NÃO é mais descartado em silêncio (F1 de
 * docs/PLANO_HARNESS_AGENTICO.md), e texto vai SEMPRE pela base — nunca pelo chip de leitura
 * inteira, que é o caminho que desliga o harness.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";

const saveFile = vi.fn();
const enviarLote = vi.fn();

vi.mock("@/lib/useLibraryFiles", () => ({ useLibraryFiles: () => ({ saveFile, files: [] }) }));
const pdfsNoAparelho = new Map<string, Blob>();
vi.mock("@/lib/pdfStore", () => ({
  blobParaDataUrl: vi.fn(async () => "data:application/pdf;base64,QUFB"),
  lerPdf: vi.fn(async (id: string) => pdfsNoAparelho.get(id) ?? null),
}));
vi.mock("@/lib/chat/enviarBase", () => ({ enviarLote: (...a: any[]) => enviarLote(...a) }));

import { MAX_ARQUIVOS_NO_ENVIO, useAnexoChat } from "@/components/chat/useAnexoChat";

const ok = (nomeArquivo: string) => ({ nomeArquivo, documentoId: "d", status: "novo" as const, trechos: 3, paginas: 1 });
const arquivo = (nome: string, tipo: string) => new File([new Uint8Array([65, 66, 67])], nome, { type: tipo });
const pdf = (n = "artigo.pdf") => arquivo(n, "application/pdf");
const txt = (n = "notas.txt") => arquivo(n, "text/plain");
const md = (n = "fichamento.md") => arquivo(n, "text/markdown");

const montar = (aoGuardar = vi.fn()) => {
  const r = renderHook(() => useAnexoChat("estudos", { focar: vi.fn(), perguntar: vi.fn(), aoGuardar }));
  return { ...r, aoGuardar };
};
const anexar = async (h: any, fs: File[]) => { await act(async () => { await h.result.current.anexarArquivos(fs); }); };
const esperarMicrotarefas = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

beforeEach(() => {
  localStorage.clear();
  pdfsNoAparelho.clear();
  saveFile.mockReset();
  enviarLote.mockReset().mockImplementation(async (fs: File[]) => fs.map((f) => ok(f.name)));
});

describe("arquivo de texto no chat", () => {
  it("um .txt vai pra BASE (chip 📚), não pelo chip de leitura inteira", async () => {
    const h = montar();
    await anexar(h, [txt()]);
    // antes desta fase: nada acontecia — nem chip, nem envio, nem aviso
    expect(h.result.current.lote).toEqual([{ id: expect.stringMatching(/^txt-/), nome: "notas" }]);
    expect(h.result.current.anexo).toBeNull();   // `fileData` DESLIGA o harness: texto nunca vai por ali
    expect(enviarLote).toHaveBeenCalledTimes(1);
    expect(enviarLote.mock.calls[0][0].map((f: File) => f.name)).toEqual(["notas.txt"]);
  });

  it(".md também, e o título perde a extensão", async () => {
    const h = montar();
    await anexar(h, [md()]);
    expect(h.result.current.lote.map((a) => a.nome)).toEqual(["fichamento"]);
  });

  it("vários arquivos de texto de uma vez — o pedido original do dono", async () => {
    const h = montar();
    await anexar(h, [txt("aula1.txt"), md("aula2.md"), txt("aula3.txt")]);
    expect(h.result.current.lote.map((a) => a.nome)).toEqual(["aula1", "aula2", "aula3"]);
    expect(enviarLote.mock.calls[0][0]).toHaveLength(3);
  });

  it("PDF + texto misturados: todos pela base, nenhum chip de leitura inteira", async () => {
    const h = montar();
    await anexar(h, [pdf("artigo.pdf"), md("notas.md")]);
    expect(h.result.current.lote.map((a) => a.nome)).toEqual(["artigo", "notas"]);
    expect(h.result.current.anexo).toBeNull();
  });

  it("SÓ PDF vai pra biblioteca — um .txt lá viraria item que não abre no leitor", async () => {
    const h = montar();
    await anexar(h, [pdf("artigo.pdf"), md("notas.md")]);
    expect(saveFile).toHaveBeenCalledTimes(1);
    expect(saveFile.mock.calls[0][0]).toMatchObject({ title: "artigo" });
  });
});

describe("o que NÃO mudou", () => {
  it("um PDF sozinho segue igual: chip de leitura inteira + base em silêncio", async () => {
    const h = montar();
    await anexar(h, [pdf()]);
    expect(h.result.current.anexo).toMatchObject({ nome: "artigo" });
    expect(h.result.current.lote).toEqual([]);
    expect(enviarLote).toHaveBeenCalledTimes(1);
  });

  it("imagem continua só anexando (Gemini Vision)", async () => {
    const h = montar();
    await anexar(h, [arquivo("foto.png", "image/png")]);
    expect(h.result.current.anexo?.id).toMatch(/^img-/);
    expect(enviarLote).not.toHaveBeenCalled();
  });

  it("o .docx ENTROU: vai pra base como o .txt, e o título perde a extensão", async () => {
    // Este teste trocou de lado de propósito. Ele dizia ".docx NÃO entrou nesta fase" — e era
    // verdade: o Word era descartado em silêncio aqui, o MESMO defeito que o .txt tinha e que o
    // cabeçalho deste arquivo documenta. O dono pediu ("chat nao ta lendo documentos .word"), o
    // conversor entrou (lib/rag/docx), e agora o Word segue o caminho do texto: pela BASE, nunca
    // pelo chip de leitura inteira, que é o que desligaria o harness.
    const h = montar();
    await anexar(h, [arquivo("tese.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document")]);
    expect(h.result.current.lote).toEqual([{ id: expect.stringMatching(/^docx-/), nome: "tese" }]);
    expect(h.result.current.anexo).toBeNull();
    expect(enviarLote).toHaveBeenCalledTimes(1);
    expect(enviarLote.mock.calls[0][0].map((f: File) => f.name)).toEqual(["tese.docx"]);
  });

  it("o .docx NÃO vai pra biblioteca — ela é acervo de PDF (arrastar de lá abre o leitor)", async () => {
    const h = montar();
    await anexar(h, [arquivo("tese.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document")]);
    expect(saveFile).not.toHaveBeenCalled();
  });

  it("o .doc ANTIGO é recusado — mas com AVISO, não em silêncio", async () => {
    // A diferença que importa: o binário pré-2007 o conversor não abre, e essa recusa TEM conserto
    // ("salve como .docx"). Sumir com o arquivo esconderia o conserto da pessoa.
    const h = montar();
    await anexar(h, [arquivo("velho.doc", "application/msword")]);
    expect(h.result.current.lote).toEqual([]);
    expect(h.result.current.anexo).toBeNull();
    expect(enviarLote).not.toHaveBeenCalled();
    expect(h.aoGuardar).toHaveBeenCalledTimes(1);
    expect(String(h.aoGuardar.mock.calls[0][0])).toMatch(/velho\.doc/);
    expect(String(h.aoGuardar.mock.calls[0][0])).toMatch(/\.docx/);   // diz o conserto
  });

  it("formato que de fato não lemos continua ignorado (um .zip, por exemplo)", async () => {
    const h = montar();
    await anexar(h, [arquivo("coisas.zip", "application/zip")]);
    expect(h.result.current.anexo).toBeNull();
    expect(h.result.current.lote).toEqual([]);
    expect(enviarLote).not.toHaveBeenCalled();
  });
});

describe("sem sessão", () => {
  it("com PDF, cai no comportamento antigo (a IA lê o primeiro)", async () => {
    enviarLote.mockResolvedValue("nao_logado");
    const h = montar();
    await anexar(h, [pdf("a.pdf"), pdf("b.pdf")]);
    await esperarMicrotarefas();
    expect(h.result.current.lote).toEqual([]);
    expect(h.result.current.anexo).toMatchObject({ nome: "a" });
  });

  it("só com texto não há pra onde cair — então a Aura DIZ, em vez de engolir o arquivo", async () => {
    enviarLote.mockResolvedValue("nao_logado");
    const h = montar();
    await anexar(h, [txt()]);
    await esperarMicrotarefas();
    expect(h.result.current.lote).toEqual([]);
    expect(h.result.current.anexo).toBeNull();
    expect(h.aoGuardar).toHaveBeenCalledWith(expect.stringContaining("entre na sua conta"));
  });
});

describe("#873 PR 3 · o anexo é da conversa, não da sala inteira", () => {
  const montarEm = (conversa: string) =>
    renderHook(({ c }) => useAnexoChat("estudos", { focar: vi.fn(), perguntar: vi.fn(), aoGuardar: vi.fn(), conversa: c }), { initialProps: { c: conversa } });

  it("conversa nova começa SEM o PDF da anterior; voltar traz o dela", async () => {
    const h = montarEm("c1");
    await anexar(h, [pdf("manual.pdf")]);
    expect(h.result.current.anexo?.nome).toBe("manual");
    h.rerender({ c: "c2" });   // "Nova conversa"
    expect(h.result.current.anexo).toBeNull();
    expect(h.result.current.anexoRef.current).toBeNull();   // o envio lê o ref: nada vai junto na conversa nova
    h.rerender({ c: "c1" });
    expect(h.result.current.anexo?.nome).toBe("manual");
  });

  it("tirar o anexo (×) numa conversa não tira da outra", async () => {
    const h = montarEm("c1");
    await anexar(h, [pdf("a.pdf")]);
    h.rerender({ c: "c2" });
    await anexar(h, [pdf("b.pdf")]);
    act(() => h.result.current.tirar());
    expect(h.result.current.anexo).toBeNull();
    h.rerender({ c: "c1" });
    expect(h.result.current.anexo?.nome).toBe("a");
  });

  it("#873 PR 4 · a página recarregou: cada conversa pega de volta o PDF dela", async () => {
    const h = montarEm("c1");
    await anexar(h, [pdf("mandacaru.pdf")]);
    const id = h.result.current.anexo!.id;
    pdfsNoAparelho.set(id, new Blob(["x"]));   // a Biblioteca guardou o arquivo no aparelho
    h.unmount();                                  // recarregar = o hook nasce de novo, sem memória
    const h2 = montarEm("c1");
    await waitFor(() => expect(h2.result.current.anexo?.nome).toBe("mandacaru"));
    const h3 = montarEm("outra");
    await new Promise((r) => setTimeout(r, 0));
    expect(h3.result.current.anexo).toBeNull();   // a conversa que não tinha anexo continua sem
  });

  it("#873 PR 4 · o × esquece o anexo guardado; arquivo que saiu da Biblioteca não volta", async () => {
    const h = montarEm("c1");
    await anexar(h, [pdf("a.pdf")]);
    pdfsNoAparelho.set(h.result.current.anexo!.id, new Blob(["x"]));
    act(() => h.result.current.tirar());
    h.unmount();
    const h2 = montarEm("c1");
    await new Promise((r) => setTimeout(r, 0));
    expect(h2.result.current.anexo).toBeNull();
    // guardado, mas o PDF sumiu do aparelho: não volta (e o ponteiro é esquecido)
    await anexar(h2, [pdf("b.pdf")]);
    h2.unmount();
    const h3 = montarEm("c1");
    await new Promise((r) => setTimeout(r, 0));
    expect(h3.result.current.anexo).toBeNull();
  });

  it("o lote 📚 também é por conversa", async () => {
    const h = montarEm("c1");
    await anexar(h, [txt("aula1.txt"), txt("aula2.txt")]);
    expect(h.result.current.lote).toHaveLength(2);
    h.rerender({ c: "c2" });
    expect(h.result.current.lote).toEqual([]);
    h.rerender({ c: "c1" });
    expect(h.result.current.lote.map((a) => a.nome)).toEqual(["aula1", "aula2"]);
  });

  it("#499 Parte 6 · os PDFs do lote vão inteiros no envio, e tirar o chip tira o arquivo", async () => {
    const h = montar();
    await anexar(h, [pdf("doc1.pdf"), pdf("doc2.pdf")]);
    expect((await h.result.current.lerLote()).map((x) => x.nome)).toEqual(["doc1", "doc2"]);
    act(() => h.result.current.tirarDoLote(h.result.current.lote[0]!.id));
    expect((await h.result.current.lerLote()).map((x) => x.nome)).toEqual(["doc2"]);
  });

  it("trocar de conversa DURANTE a leitura não troca nem vaza os arquivos", async () => {
    const h = renderHook(({ c }) => useAnexoChat("estudos", { focar: vi.fn(), perguntar: vi.fn(), conversa: c }), { initialProps: { c: "A" } });
    await anexar(h, [pdf("a1.pdf"), pdf("a2.pdf")]);
    const envioDaA = h.result.current.lerLote();
    h.rerender({ c: "B" });
    expect((await envioDaA).map((x) => x.nome)).toEqual(["a1", "a2"]);
    expect(await h.result.current.lerLote()).toEqual([]);          // a B começa sem os arquivos da A
    h.rerender({ c: "A" });
    expect((await h.result.current.lerLote()).map((x) => x.nome)).toEqual(["a1", "a2"]);
  });

  it("Word sem tipo (Windows) chega com o tipo certo — o nome no chip já não tem a extensão", async () => {
    const h = montar();
    await anexar(h, [arquivo("tese.docx", ""), pdf("b.pdf")]);
    const [w, p] = await h.result.current.lerLote();
    expect(w!.dataUrl).toMatch(/^data:application\/vnd\.openxmlformats[^;]*;base64,QUFB$/);
    expect(p!.dataUrl).toMatch(/^data:application\/pdf;base64,/);
  });

  it("pasta com muitos PDFs: só os primeiros vão inteiros; o resto segue pela base", async () => {
    const h = montar();
    await anexar(h, Array.from({ length: 9 }, (_, i) => pdf(`d${i}.pdf`)));
    expect(h.result.current.lote).toHaveLength(9);
    expect(await h.result.current.lerLote()).toHaveLength(MAX_ARQUIVOS_NO_ENVIO);
  });
});
