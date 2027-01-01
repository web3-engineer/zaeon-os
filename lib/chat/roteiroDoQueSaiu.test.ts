import { describe, expect, it } from "vitest";
import { sanitizeHistory } from "@/lib/ai/history";
import { MAX_LINHA_PEDIDO, MAX_ROTEIRO, comeco, foraDaJanela, roteiroDoQueSaiu } from "./roteiroDoQueSaiu";

const conversa = (n: number, texto = (i: number, quem: string) => `${quem} ${i}`) => Array.from({ length: n }, (_, i) => (i % 2 ? { role: "model", text: texto(i, "resposta") } : { role: "user", text: texto(i, "pedido") }));
describe("roteiro do que saiu da janela do chat", () => {
  it("conversa que cabe inteira na janela não ganha roteiro", () => {
    expect(roteiroDoQueSaiu(conversa(8), 20)).toBe(""); expect(roteiroDoQueSaiu([], 20)).toBe(""); expect(roteiroDoQueSaiu([{ role: "user", text: "só o primeiro" }], 0)).toBe("");
  });
  it("lista em ordem o que saiu, sem o primeiro pedido (que a âncora já devolve) e sem o que ainda é relido", () => {
    const r = roteiroDoQueSaiu(conversa(10), 4);
    expect(r.split("\n").slice(2, -1)).toEqual(["Você respondeu: resposta 1", "A pessoa pediu: pedido 2", "Você respondeu: resposta 3", "A pessoa pediu: pedido 4", "Você respondeu: resposta 5"]);
    expect(r).not.toContain("pedido 0"); expect(r).not.toContain("pedido 6"); expect(r).toMatch(/^O QUE JÁ PASSOU NESTA CONVERSA/); expect(r.endsWith('"""')).toBe(true);
  });
  it("acompanha a janela de verdade do servidor", () => {
    const c = conversa(34), vistas = sanitizeHistory(c.map((m) => ({ role: m.role, parts: [{ text: m.text }] }))).length;
    const r = roteiroDoQueSaiu(c, vistas);
    expect(vistas).toBeLessThan(34); expect(r).toContain(`pedido ${34 - vistas - 2}`); expect(r).not.toContain(`: pedido ${34 - vistas}\n`);
  });
  it("cada linha é o começo do texto, numa linha só, sem marcação, bloco de código nem aspas que fechem a citação", () => {
    expect(comeco('## Título\n\n**negrito** e """aspas"""\n```js\nx()\n```\nfim', 200)).toBe('Título negrito e "aspas" [código] fim');
    const longo = comeco("palavra ".repeat(60), MAX_LINHA_PEDIDO);
    expect(longo.length).toBeLessThanOrEqual(MAX_LINHA_PEDIDO + 1); expect(longo.endsWith("…")).toBe(true); expect(longo).not.toMatch(/palavr…$/);
    expect(comeco(null, 10)).toBe(""); expect(comeco("   ", 10)).toBe("");
  });
  it("passando do teto, ficam as mais recentes e o bloco diz quantas omitiu", () => {
    const r = roteiroDoQueSaiu(conversa(120, (i, q) => `${q} ${i} ${"x".repeat(120)}`), 10), corpo = r.split("\n").slice(2, -1);
    expect(corpo[0]).toMatch(/^\(\d+ linhas mais antigas omitidas\)$/); expect(corpo.slice(1).join("\n").length).toBeLessThanOrEqual(MAX_ROTEIRO);
    expect(corpo[corpo.length - 1]).toContain("resposta 109"); expect(r).not.toContain("resposta 1 x");
  });
  it("mensagem vazia ou sem texto não vira linha, e papel desconhecido conta como da pessoa", () => {
    const r = roteiroDoQueSaiu([{ role: "user", text: "primeiro" }, { role: "model", text: "  " }, { role: "model" }, { text: "sem papel" }, { role: "assistant", text: "ok" }, { role: "user", text: "última" }], 1);
    expect(r.split("\n").slice(2, -1)).toEqual(["A pessoa pediu: sem papel", "Você respondeu: ok"]);
  });
  it("conta, como o servidor, quantas mensagens antigas saíram da releitura", () => {
    expect(foraDaJanela([])).toEqual({ fora: 0, relidas: 0 }); expect(foraDaJanela(conversa(20))).toEqual({ fora: 0, relidas: 20 });
    expect(foraDaJanela(conversa(21))).toEqual({ fora: 10, relidas: 11 }); expect(foraDaJanela(conversa(34))).toEqual({ fora: 20, relidas: 14 });
    // seguidas do mesmo lado contam como uma, e as vazias não contam: nada de aviso falso
    expect(foraDaJanela([...Array.from({ length: 30 }, () => ({ role: "user", text: "oi" })), { role: "assistant", text: "" }])).toEqual({ fora: 0, relidas: 1 });
  });
});
