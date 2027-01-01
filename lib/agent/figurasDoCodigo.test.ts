import { describe, expect, it, vi } from "vitest";
import { ehPng, figuraEhDe, guardarFiguras, lerFigura, marcaDoDono } from "./figurasDoCodigo-server";
import { ID_DE_FIGURA, anexarFiguras, blocoDaFigura, enderecoDaFigura, figuraDoBlocoDeCodigo } from "@/lib/chat/figuraDoCodigo";

const ENV = { NEXTAUTH_SECRET: ["segredo", "de", "teste"].join("-") };
const png = (resto = 40) => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(resto, 1)]);
const b64 = (b: Buffer) => b.toString("base64");

describe("figuras do código — guardar e entregar", () => {
  it("guarda só PNG de verdade, com o identificador marcado pelo dono; sem segredo ou sem pessoa não guarda nada", async () => {
    const gravar = vi.fn(async () => "ok");
    const refs = await guardarFiguras("ana", [{ nome: "g.png", base64: b64(png()) }, { nome: "falso.png", base64: b64(Buffer.from("<svg onload=alert(1)>" + "x".repeat(40))) }, { nome: "grande.png", base64: b64(png(1_500_001)) }], { env: ENV, gravar });
    expect(refs).toHaveLength(1); expect(refs[0].nome).toBe("g.png"); expect(refs[0].id).toMatch(ID_DE_FIGURA); expect(gravar).toHaveBeenCalledTimes(1);
    expect(figuraEhDe(refs[0].id, "ana", ENV)).toBe(true); expect(figuraEhDe(refs[0].id, "bia", ENV)).toBe(false); expect(figuraEhDe(refs[0].id, "ana", { NEXTAUTH_SECRET: "outro" })).toBe(false);
    expect(await guardarFiguras("ana", [{ nome: "g.png", base64: b64(png()) }], { env: {}, gravar })).toEqual([]); expect(await guardarFiguras(undefined, [{ nome: "g.png", base64: b64(png()) }], { env: ENV, gravar })).toEqual([]);
    expect(marcaDoDono("ana", ENV)).toHaveLength(20); expect(marcaDoDono("ana", {})).toBeNull(); expect(ehPng(Buffer.from("abc"))).toBe(false);
  });
  it("no máximo quatro por turno, e o disco falhando não derruba o turno", async () => {
    const cinco = Array.from({ length: 5 }, (_, i) => ({ nome: `${i}.png`, base64: b64(png()) }));
    expect(await guardarFiguras("ana", cinco, { env: ENV, gravar: async () => "ok" })).toHaveLength(4);
    expect(await guardarFiguras("ana", cinco, { env: ENV, gravar: async () => { throw new Error("disco cheio"); } })).toEqual([]);
  });
  it("só o dono lê; identificador torto, de outra pessoa, arquivo sumido ou que não é PNG dão nada", async () => {
    const [ref] = await guardarFiguras("ana", [{ nome: "g.png", base64: b64(png()) }], { env: ENV, gravar: async () => "ok" });
    const ler = vi.fn(async () => png());
    expect(await lerFigura(ref.id, "ana", { env: ENV, ler })).toEqual(png());
    expect(await lerFigura(ref.id, "bia", { env: ENV, ler })).toBeNull(); expect(await lerFigura("../../etc/passwd", "ana", { env: ENV, ler })).toBeNull(); expect(ler).toHaveBeenCalledTimes(1);
    expect(await lerFigura(ref.id, "ana", { env: ENV, ler: async () => { throw new Error("sumiu"); } })).toBeNull();
    expect(await lerFigura(ref.id, "ana", { env: ENV, ler: async () => Buffer.from("<html>" + "x".repeat(40)) })).toBeNull();
  });
});

describe("figuras do código — o bloco na resposta", () => {
  const ID = "fg" + "a".repeat(20) + "_" + "b".repeat(24);
  it("o bloco vai e volta; identificador fora do formato e outra linguagem não viram figura", () => {
    const bloco = blocoDaFigura({ id: ID, nome: "gráfico <b>.png" }), corpo = bloco.split("\n")[1];
    expect(figuraDoBlocoDeCodigo("figura-codigo", corpo)).toEqual({ id: ID, nome: "grfico b.png" }); expect(enderecoDaFigura(ID)).toBe(`/api/ai/figura/${ID}`);
    for (const ruim of ['{"id":"../x"}', '{"id":"https://fora.exemplo.org/a.png"}', "{", '{"nome":"a"}']) expect(figuraDoBlocoDeCodigo("figura-codigo", ruim), ruim).toBeNull();
    expect(figuraDoBlocoDeCodigo("json", corpo)).toBeNull();
  });
  it("tira o bloco que o modelo escreveu e põe só os das figuras guardadas, no fim do núcleo", () => {
    const forjado = "Veja:\n\n```figura-codigo\n{\"id\":\"" + ID + "\"}\n```\n\nfim";
    expect(anexarFiguras({ nucleo: forjado, desenvolvimento: forjado }, [])).toEqual({ nucleo: "Veja:\n\nfim", desenvolvimento: "Veja:\n\nfim" });
    const com = anexarFiguras({ nucleo: "Resultado." }, [{ id: ID, nome: "g.png" }, { id: "torto", nome: "x" }]);
    expect(com.nucleo).toBe("Resultado.\n\n" + blocoDaFigura({ id: ID, nome: "g.png" })); expect(com.nucleo.match(/```figura-codigo/g)).toHaveLength(1);
  });
});
