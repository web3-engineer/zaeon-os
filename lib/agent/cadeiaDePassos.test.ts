import { describe, expect, it } from "vitest";
import { rodarCadeia } from "./cadeiaDePassos";

const LOG = ["10:01 ERRO banco timeout", "10:02 info api ok", "10:03 ERRO api 500", "10:04 erro banco timeout", "10:05 ERRO banco recusou", ""].join("\n");
describe("cadeia de passos sem modelo", () => {
  it("cada passo recebe a saída do anterior e guarda quantas linhas saíram", () => {
    const r = rodarCadeia(LOG, "filtrar erro | coluna 3 | contar | primeiros 1");
    expect(r).toEqual({ ok: true, linhas: ["3\tbanco"], etapas: [{ passo: "filtrar erro", linhas: 4 }, { passo: "coluna 3", linhas: 4 }, { passo: "contar", linhas: 2 }, { passo: "primeiros 1", linhas: 1 }] });
  });
  it("os passos de texto, ordem e corte", () => {
    const l = (c: string, t = "b 2\na 10\nb 2\n  \na 9") => { const r = rodarCadeia(t, c); return r.ok ? r.linhas : r.erro; };
    expect(l("aparar | unicos | ordenar")).toEqual(["a 9", "a 10", "b 2"]); expect(l("aparar | inverter | ultimos 2")).toEqual(["a 10", "b 2"]); expect(l("excluir a | aparar | numerar")).toEqual(["1\tb 2", "2\tb 2"]);
    expect(l('trocar "b 2" x | MAIÚSCULAS | primeiros 1')).toEqual(["X"]); expect(l("minusculas | trocar a", "AbA")).toEqual(["b"]); expect(l("coluna 2 ;", "x;y;z\nsó")).toEqual(["y"]); expect(l("ultimos 0")).toEqual([]);
    expect(l('filtrar ".*"')).toEqual([]);
  });
  it("erros dizem o que falta e param onde quebrou", () => {
    expect(rodarCadeia(LOG, "")).toMatchObject({ ok: false, erro: "Escreva ao menos um passo." }); expect(rodarCadeia(LOG, "ordenar || unicos")).toMatchObject({ ok: false, erro: "Há um passo vazio entre duas barras." });
    expect(rodarCadeia(LOG, "ordenar | apagar tudo")).toMatchObject({ ok: false, etapas: [{ passo: "ordenar", linhas: 5 }] }); expect((rodarCadeia(LOG, "apagar") as { erro: string }).erro).toMatch(/^Não conheço o passo apagar\. Passos: filtrar,/);
    expect(rodarCadeia(LOG, "coluna x")).toMatchObject({ ok: false, erro: "coluna: diga o número da coluna, a partir de 1." }); expect(rodarCadeia(LOG, "primeiros")).toMatchObject({ ok: false }); expect(rodarCadeia(LOG, "filtrar")).toMatchObject({ ok: false, erro: "filtrar: diga o texto." });
    expect(rodarCadeia(LOG, Array(21).fill("ordenar").join("|"))).toMatchObject({ ok: false, erro: "São passos demais; o limite é 20." });
  });
});
