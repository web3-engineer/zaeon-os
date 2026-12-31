import { describe, expect, it } from "vitest";
import { comparacaoEmTexto, comparar, lerManifesto, manifestoEmJson, manifestoEmSha256sum, montarManifesto, sha256Hex, type Registro } from "./proveniencia";

const h = (c: string) => c.repeat(64), r = (caminho: string, c: string, bytes: number | null = 10): Registro => ({ caminho, bytes, sha256: h(c) });
describe("proveniência de dados", () => {
  it("o SHA-256 confere com os valores conhecidos", async () => {
    expect(await sha256Hex(new TextEncoder().encode("abc"))).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(await sha256Hex(new Uint8Array(0))).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
  });
  it("monta o manifesto em ordem, sem repetidos nem hash inválido, e ele vai e volta em JSON e em sha256sum", () => {
    const m = montarManifesto([r("dados\\treino.csv", "b"), r("./dados/a.csv", "A"), r("dados/a.csv", "c"), { caminho: "ruim.bin", bytes: 1, sha256: "xyz" }, r("", "d"), r("n.bin", "e", -3)], { agora: new Date("2026-12-31T12:00:00Z"), nota: " corrida 7\n" });
    expect(m).toEqual({ versao: 1, feitoEm: "2026-12-31T12:00:00.000Z", nota: "corrida 7", arquivos: [{ caminho: "dados/a.csv", bytes: 10, sha256: h("a") }, { caminho: "dados/treino.csv", bytes: 10, sha256: h("b") }, { caminho: "n.bin", bytes: null, sha256: h("e") }] });
    expect(lerManifesto(manifestoEmJson(m))).toEqual({ manifesto: m, ignoradas: 0 });
    const s = lerManifesto(manifestoEmSha256sum(m) + "# nota\nlinha solta\n" + h("F") + " *bin/x.bin\n"); expect("manifesto" in s && s.ignoradas).toBe(1); expect("manifesto" in s && s.manifesto.arquivos.map((a) => [a.caminho, a.bytes])).toEqual([["bin/x.bin", null], ["dados/a.csv", null], ["dados/treino.csv", null], ["n.bin", null]]);
  });
  it("manifesto vazio, JSON quebrado, JSON de outra coisa e texto solto avisam em palavras", () => {
    expect(lerManifesto("  ")).toEqual({ erro: "O manifesto está vazio." }); expect(lerManifesto('{"arquivos": [')).toEqual({ erro: "O manifesto parece JSON, mas não consegui ler. Confira se foi colado inteiro." });
    expect(lerManifesto('{"nome": "x"}')).toEqual({ erro: "Este JSON não tem a lista de arquivos de um manifesto." }); expect(lerManifesto('{"arquivos": [{"caminho": "a", "sha256": "curto"}, 3]}')).toEqual({ erro: "Não achei nenhum arquivo com impressão digital válida neste manifesto." });
    expect(lerManifesto("qualquer coisa")).toEqual({ erro: "Não reconheci o manifesto. Cole o JSON baixado aqui ou a saída do comando sha256sum." });
  });
  it("compara: igual, mudou, sumiu, novo e só mudou de nome", () => {
    const m = montarManifesto([r("a.csv", "a"), r("b.csv", "b"), r("c.csv", "c"), r("d.csv", "d")]);
    const tudo = comparar(m, [r("d.csv", "d"), r("c.csv", "c"), r("b.csv", "b"), r("a.csv", "a")]); expect(tudo.igual).toBe(true); expect(comparacaoEmTexto(tudo)).toBe("Os dados são os mesmos: 4 arquivos conferem com o manifesto.");
    const c = comparar(m, [r("a.csv", "a"), r("b.csv", "9"), r("renomeado.csv", "c"), r("extra.csv", "e")]);
    expect(c).toEqual({ iguais: ["a.csv"], mudaram: [{ caminho: "b.csv", antes: h("b"), agora: h("9") }], movidos: [{ de: "c.csv", para: "renomeado.csv" }], faltam: ["d.csv"], novos: ["extra.csv"], igual: false });
    expect(comparacaoEmTexto(c)).toBe("Os dados não são os mesmos: 1 mudou, 1 sumiu, 1 é novo, 1 só mudou de nome; 1 confere.");
    expect(comparacaoEmTexto(comparar(montarManifesto([r("a", "a")]), [r("a", "a")]))).toBe("Os dados são os mesmos: 1 arquivo confere com o manifesto.");
    const dup = comparar(montarManifesto([r("x1", "a"), r("x2", "a")]), [r("y1", "a")]); expect(dup.movidos).toEqual([{ de: "x1", para: "y1" }]); expect(dup.faltam).toEqual(["x2"]);
  });
});
