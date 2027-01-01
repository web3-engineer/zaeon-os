import { describe, expect, it } from "vitest";
import { CHAVE_VERSOES_CORTADAS, MAX_CONVERSAS_COM_VERSOES, MAX_LETRAS_NA_MENSAGEM, MAX_MENSAGENS_NA_VERSAO, MAX_VERSOES_POR_CONVERSA, emVersao, esquecerVersoes, guardarVersao, lerVersoes, perguntaDaVersao, versoesDaConversa } from "./versoesCortadas";

const guarda = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }; };
const par = (p: string, r: string) => [{ role: "user", text: p }, { role: "assistant", text: r }];

describe("versões cortadas da conversa", () => {
  it("guarda só mensagem com texto, dentro dos tetos; pergunta sem resposta não vira versão", () => {
    const v = emVersao([{ role: "user", text: " por que o céu é azul? " }, { role: "assistant", text: "" }, { role: "assistant", text: "x".repeat(9000) }], 7)!;
    expect(v.em).toBe(7); expect(v.mensagens.map((m) => m.de)).toEqual(["pessoa", "agente"]); expect(v.mensagens[0]!.texto).toBe("por que o céu é azul?"); expect(v.mensagens[1]!.texto.length).toBe(MAX_LETRAS_NA_MENSAGEM);
    expect(emVersao([{ role: "user", text: "só a pergunta" }], 1)).toBeNull(); expect(emVersao([], 1)).toBeNull();
    expect(emVersao(Array.from({ length: 80 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", text: `m${i}` })), 1)!.mensagens.length).toBe(MAX_MENSAGENS_NA_VERSAO);
  });
  it("a versão mais nova vem primeiro, cada conversa tem as suas, e o teto por conversa tira as mais velhas", () => {
    const g = guarda();
    guardarVersao(g, "a", par("primeira", "r1"), 1); guardarVersao(g, "b", par("da outra", "rb"), 2);
    expect(guardarVersao(g, "a", par("segunda", "r2"), 3).map(perguntaDaVersao)).toEqual(["segunda", "primeira"]);
    expect(versoesDaConversa(g, "b").map(perguntaDaVersao)).toEqual(["da outra"]); expect(versoesDaConversa(g, "c")).toEqual([]); expect(versoesDaConversa(g, null)).toEqual([]);
    for (let i = 0; i < 9; i++) guardarVersao(g, "a", par(`p${i}`, "r"), 10 + i);
    expect(versoesDaConversa(g, "a").length).toBe(MAX_VERSOES_POR_CONVERSA); expect(perguntaDaVersao(versoesDaConversa(g, "a")[0]!)).toBe("p8");
  });
  it("corte sem resposta não grava nada, e esquecer tira só a conversa pedida", () => {
    const g = guarda();
    expect(guardarVersao(g, "a", [{ role: "user", text: "x" }], 1)).toEqual([]); expect(g.getItem(CHAVE_VERSOES_CORTADAS)).toBeNull();
    guardarVersao(g, "a", par("p", "r"), 1); guardarVersao(g, "b", par("q", "s"), 2); esquecerVersoes(g, "a"); esquecerVersoes(g, "nao-existe");
    expect(versoesDaConversa(g, "a")).toEqual([]); expect(versoesDaConversa(g, "b").length).toBe(1);
  });
  it("passado o teto de conversas, saem as que tiveram corte há mais tempo", () => {
    const g = guarda();
    for (let i = 0; i < MAX_CONVERSAS_COM_VERSOES + 5; i++) guardarVersao(g, `c${i}`, par("p", "r"), i);
    const todas = lerVersoes(g.getItem(CHAVE_VERSOES_CORTADAS));
    expect(Object.keys(todas).length).toBe(MAX_CONVERSAS_COM_VERSOES); expect(todas.c0).toBeUndefined(); expect(todas[`c${MAX_CONVERSAS_COM_VERSOES + 4}`]).toBeTruthy();
  });
  it("o que está guardado fora do formato é ignorado, sem quebrar", () => {
    expect(lerVersoes("não é json")).toEqual({}); expect(lerVersoes("[1,2]")).toEqual({}); expect(lerVersoes(null)).toEqual({});
    expect(lerVersoes(JSON.stringify({ a: "texto", b: [{ em: 1, mensagens: [{ de: "outro", texto: "x" }, { de: "agente", texto: " ok " }] }, null, { em: "z", mensagens: "nada" }] }))).toEqual({ b: [{ em: 1, mensagens: [{ de: "agente", texto: "ok" }] }] });
  });
});
