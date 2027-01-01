import { describe, expect, it } from "vitest";
import { MAX_INSTRUCOES, ehPadrao, lerPreferencias, PREFERENCIAS_PADRAO } from "@/lib/agent/preferenciasDoTurno";
import { CHAVE_INSTRUCOES_DA_CONVERSA, MAX_CONVERSAS_GUARDADAS, MAX_DA_CONVERSA, comAsDaConversa, gravarInstrucoesDaConversa, instrucoesDaConversa, juntarInstrucoes, lerGuardadas } from "./instrucoesDaConversa";

const guarda = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m }; };
describe("instruções só desta conversa", () => {
  it("cada conversa guarda as suas; texto vazio esquece; conversa sem nada devolve vazio", () => {
    const g = guarda();
    gravarInstrucoesDaConversa(g, "a", "  Responda em inglês.  ", 1); gravarInstrucoesDaConversa(g, "b", "Passo a passo.", 2);
    expect(instrucoesDaConversa(g, "a")).toBe("Responda em inglês."); expect(instrucoesDaConversa(g, "b")).toBe("Passo a passo.");
    expect(instrucoesDaConversa(g, "c")).toBe(""); expect(instrucoesDaConversa(g, null)).toBe("");
    gravarInstrucoesDaConversa(g, "a", "   ", 3);
    expect(instrucoesDaConversa(g, "a")).toBe(""); expect(Object.keys(lerGuardadas(g.m.get(CHAVE_INSTRUCOES_DA_CONVERSA)!))).toEqual(["b"]);
  });
  it("corta no teto, e passado o número de conversas saem as mexidas há mais tempo", () => {
    const g = guarda();
    gravarInstrucoesDaConversa(g, "x", "z".repeat(1000), 0);
    expect(instrucoesDaConversa(g, "x").length).toBe(MAX_DA_CONVERSA);
    for (let i = 1; i <= MAX_CONVERSAS_GUARDADAS; i++) gravarInstrucoesDaConversa(g, `c${i}`, "oi", i);
    expect(instrucoesDaConversa(g, "x")).toBe(""); expect(instrucoesDaConversa(g, "c1")).toBe("oi");
    expect(Object.keys(lerGuardadas(g.m.get(CHAVE_INSTRUCOES_DA_CONVERSA)!)).length).toBe(MAX_CONVERSAS_GUARDADAS);
  });
  it("o que estiver guardado fora do formato é ignorado sem quebrar", () => {
    for (const ruim of [null, "", "{", "[]", "7", JSON.stringify({ a: "texto", b: { t: 5 }, c: null, d: { t: "vale", em: "x" } })]) expect(() => lerGuardadas(ruim)).not.toThrow();
    expect(lerGuardadas(JSON.stringify({ a: "texto", d: { t: "vale", em: "x" } }))).toEqual({ d: { t: "vale", em: 0 } });
  });
  it("junta as duas com as da conversa na frente, dentro do teto que o servidor aceita", () => {
    expect(juntarInstrucoes("Curto.", "")).toBe("Curto."); expect(juntarInstrucoes(undefined, "Em inglês.")).toBe("Só nesta conversa: Em inglês.");
    expect(juntarInstrucoes("Curto.", "Em inglês.")).toBe("Só nesta conversa: Em inglês.\nEm toda conversa: Curto.");
    const cheio = juntarInstrucoes("g".repeat(MAX_INSTRUCOES), "c".repeat(MAX_DA_CONVERSA));
    expect(cheio.length).toBeLessThanOrEqual(MAX_INSTRUCOES); expect(cheio).toContain("c".repeat(MAX_DA_CONVERSA)); expect(cheio).toContain("Em toda conversa: g");
    expect(lerPreferencias({ esforco: "normal", instrucoes: cheio }).instrucoes).toBe(cheio);
  });
  it("nos ajustes do pedido: sem instrução da conversa nada muda; com ela, o pedido deixa de ser o padrão", () => {
    expect(comAsDaConversa(PREFERENCIAS_PADRAO, "")).toBe(PREFERENCIAS_PADRAO);
    const p = comAsDaConversa(PREFERENCIAS_PADRAO, "Em inglês.");
    expect(ehPadrao(p)).toBe(false); expect(p.instrucoes).toBe("Só nesta conversa: Em inglês."); expect(PREFERENCIAS_PADRAO.instrucoes).toBeUndefined();
  });
});
