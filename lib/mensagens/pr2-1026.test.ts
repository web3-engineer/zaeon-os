/** #1026 PR 2 — as contas: girar, cortar e a ordem (15 a 17), "Ana removeu Leo" (18) e o PDF em pedaços (19). */
import { describe, it, expect, vi } from "vitest";
import { CORTE_MIN, INTEIRA, edicaoUtil, girar, mudarOrdem, puxar, recorte, type Edicao } from "./editarFoto";
import { abrirEmPedacos, criarGuarda, lerFaixa } from "./lerAnexo";
import { textoRemovido } from "@/lib/canal/presenca";

describe("girar e cortar", () => {
  it("quatro giros voltam ao começo, e o corte acompanha a foto", () => {
    const c = { x: 0.1, y: 0.2, l: 0.3, a: 0.4 };
    const um = girar({ giro: 0, corte: c });
    // o canto de cima à esquerda vai para cima à direita
    expect(um.giro).toBe(90);
    expect(um.corte!.x).toBeCloseTo(0.4); expect(um.corte!.y).toBeCloseTo(0.1); expect(um.corte!.l).toBe(0.4); expect(um.corte!.a).toBe(0.3);
    let e: Edicao = { giro: 0, corte: c };
    for (let i = 0; i < 4; i++) e = girar(e);
    expect(e.giro).toBe(0);
    expect(e.corte!.x).toBeCloseTo(0.1); expect(e.corte!.y).toBeCloseTo(0.2);
  });
  it("o pedaço em pixels é o mesmo conteúdo antes e depois de girar", () => {
    expect(recorte(1000, 500, { giro: 0, corte: { x: 0.1, y: 0.2, l: 0.5, a: 0.4 } })).toEqual({ x: 100, y: 100, l: 500, a: 200 });
    expect(recorte(1000, 500, { giro: 90 })).toEqual({ x: 0, y: 0, l: 500, a: 1000 });
    const r = recorte(1000, 500, girar({ giro: 0, corte: { x: 0.1, y: 0.2, l: 0.5, a: 0.4 } }));
    expect([Math.round(r.l), Math.round(r.a)]).toEqual([200, 500]);
  });
  it("sem nada para mudar, a foto vai como veio", () => {
    expect(edicaoUtil({ giro: 0 })).toBeUndefined();
    expect(edicaoUtil({ giro: 0, corte: INTEIRA })).toBeUndefined();
    expect(edicaoUtil({ giro: 90, corte: INTEIRA })).toEqual({ giro: 90 });
  });
  it("a moldura não sai da foto nem some", () => {
    const m = puxar(INTEIRA, "se", -5, -5);
    expect(m.l).toBeCloseTo(CORTE_MIN); expect(m.a).toBeCloseTo(CORTE_MIN);
    expect(puxar({ x: 0.5, y: 0.5, l: 0.4, a: 0.4 }, "meio", 9, -9)).toEqual({ x: 0.6, y: 0, l: 0.4, a: 0.4 });
    expect(puxar({ x: 0.2, y: 0.2, l: 0.5, a: 0.5 }, "o", -1, 0.3)).toMatchObject({ x: 0, y: 0.2, a: expect.closeTo(0.5) });
  });
  it("a ordem muda só entre as fotos; o PDF fica no lugar dele", () => {
    const xs = ["a", "pdf", "b", "c"].map((chave) => ({ chave }));
    const foto = (x: { chave: string }) => x.chave !== "pdf";
    expect(mudarOrdem(xs, foto, "a", "c").map((x) => x.chave)).toEqual(["b", "pdf", "c", "a"]);
    expect(mudarOrdem(xs, foto, "c", "a").map((x) => x.chave)).toEqual(["c", "pdf", "a", "b"]);
    expect(mudarOrdem(xs, foto, "a", "pdf")).toEqual(xs);
  });
});

it("remover é diferente de sair", () => {
  expect(textoRemovido("Leo", { grupo: true, por: "Ana" })).toBe("Ana removeu Leo");
  expect(textoRemovido("Leo", { grupo: true })).toBe("Leo saiu do grupo");
});

describe("o arquivo em pedaços", () => {
  const TOTAL = 1050, PED = 100;
  const dados = Uint8Array.from({ length: TOTAL }, (_, i) => i % 251);
  const leitor = () => vi.fn(async (de: number, ate: number) => Array.from({ length: ate - de + 1 }, (_, i) => dados.slice((de + i) * PED, (de + i + 1) * PED)));
  const abrir = (ler: ReturnType<typeof leitor>, guarda = criarGuarda(), faixa: { inicio: number; fim: number } | null = null) =>
    new Response(abrirEmPedacos({ id: "x", total: TOTAL, pedaco: PED, faixa, ler, guarda })).arrayBuffer().then((b) => new Uint8Array(b));

  it("o cabeçalho Range", () => {
    expect(lerFaixa("bytes=0-99", 1000)).toEqual({ inicio: 0, fim: 99 });
    expect(lerFaixa("bytes=900-5000", 1000)).toEqual({ inicio: 900, fim: 999 });
    expect(lerFaixa("bytes=-100", 1000)).toEqual({ inicio: 900, fim: 999 });
    expect(lerFaixa("bytes=1000-", 1000)).toBe("fora");
    for (const r of [null, "", "bytes=-", "bytes=5-2", "bytes=0-1,5-6", "itens=0-1"]) expect(lerFaixa(r, 1000)).toBeNull();
  });
  it("chega inteiro e igual; o primeiro pedaço é pedido sozinho", async () => {
    const ler = leitor();
    expect(await abrir(ler)).toEqual(dados);
    expect(ler.mock.calls[0]).toEqual([0, 0]);
  });
  it("um trecho no meio traz só os bytes dele e só os pedaços que precisa", async () => {
    const ler = leitor();
    expect(await abrir(ler, undefined, { inicio: 250, fim: 420 })).toEqual(dados.slice(250, 421));
    expect(ler.mock.calls.flat().every((n) => n >= 2 && n <= 4)).toBe(true);
  });
  it("abrir de novo (ou dois ao mesmo tempo) não volta ao banco", async () => {
    const ler = leitor(), guarda = criarGuarda();
    const lidos = () => ler.mock.calls.reduce((s, [de, ate]) => s + ate - de + 1, 0);
    await Promise.all([abrir(ler, guarda), abrir(ler, guarda)]);
    expect(lidos()).toBe(11);
    expect(await abrir(ler, guarda)).toEqual(dados);
    expect(lidos()).toBe(11);
  });
  it("a memória tem limite: sai o usado há mais tempo", async () => {
    const ler = leitor(), guarda = criarGuarda(200);
    await guarda.pedacos("x", 0, 0, ler); await guarda.pedacos("x", 1, 1, ler);
    await guarda.pedacos("x", 0, 0, ler); // usado agora
    await guarda.pedacos("x", 2, 2, ler); // o 1 sai
    ler.mockClear();
    await guarda.pedacos("x", 0, 0, ler); expect(ler).not.toHaveBeenCalled();
    await guarda.pedacos("x", 1, 1, ler); expect(ler).toHaveBeenCalledTimes(1);
  });
  it("faltou um pedaço no banco: dá erro, e não um arquivo quebrado; a próxima tentativa lê de novo", async () => {
    const guarda = criarGuarda();
    await expect(abrir(vi.fn(async () => []) as never, guarda)).rejects.toThrow();
    expect(await abrir(leitor(), guarda)).toEqual(dados);
  });
  it("o que acabou de subir já está na memória", async () => {
    const ler = leitor(), guarda = criarGuarda();
    guarda.encher("x", dados, PED);
    expect(await abrir(ler, guarda)).toEqual(dados);
    expect(ler).not.toHaveBeenCalled();
  });
});
