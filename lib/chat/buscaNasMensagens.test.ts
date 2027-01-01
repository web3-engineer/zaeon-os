import { describe, expect, it } from "vitest";
import { acharNaConversa, acharNasConversas, casaTitulo, rotuloDoAchado, semAcento, trechoEmVolta } from "./buscaNasMensagens";

describe("busca nas mensagens das conversas", () => {
  it("compara sem acento e sem maiúscula, mantendo o comprimento do texto", () => {
    expect(semAcento("Fotossíntese É AÇÃO")).toBe("fotossintese e acao"); expect(semAcento("ﬁm İ ß").length).toBe("ﬁm İ ß".length);
    expect(casaTitulo("Revisão de Química", "quimica")).toBe(true); expect(casaTitulo("Revisão", "  ")).toBe(false); expect(casaTitulo("Mitose", "meiose")).toBe(false);
  });
  it("acha na mensagem mais recente, diz de quem é e em quantas mensagens aparece", () => {
    const ms = [{ role: "user", text: "Me explica a fotossíntese?" }, { role: "assistant", text: "A fotossíntese acontece nos cloroplastos.\n\nEla usa luz, água e gás carbônico para produzir glicose e liberar oxigênio no processo todo." }, { role: "user", text: "e a respiração?" }];
    expect(acharNaConversa(ms, "FOTOSSINTESE")).toEqual({ trecho: "A fotossíntese acontece nos cloroplastos. Ela…", de: "resposta", vezes: 2 });
    expect(acharNaConversa(ms, "respiracao")).toEqual({ trecho: "e a respiração?", de: "voce", vezes: 1 }); expect(acharNaConversa(ms, "glicose")!.trecho).toBe("…e gás carbônico para produzir glicose e liberar oxigênio no processo…");
    expect(acharNaConversa(ms, "fo")).toBeNull(); expect(acharNaConversa(ms, "mitocôndria")).toBeNull(); expect(acharNaConversa([{ role: "user" }, { text: 3 }, null as never], "abc")).toBeNull();
    expect(rotuloDoAchado(acharNaConversa(ms, "fotossintese")!)).toBe("Resposta: A fotossíntese acontece nos cloroplastos. Ela… (em 2 mensagens)"); expect(rotuloDoAchado(acharNaConversa(ms, "respiracao")!)).toBe("Você: e a respiração?");
  });
  it("o trecho corta em palavra inteira quando dá, e não estoura em texto sem espaço", () => {
    expect(trechoEmVolta("abc", 0, 3)).toBe("abc"); expect(trechoEmVolta("x".repeat(200), 100, 3)).toBe(`…${"x".repeat(71)}…`);
    expect(trechoEmVolta("um dois três quatro cinco seis sete oito nove dez onze doze treze catorze quinze", 40, 4, 10)).toBe("…sete oito nove dez onze…");
  });
  it("varre várias conversas, pula a que não tem o termo e sobrevive a armazém que estoura", () => {
    const guardado: Record<string, unknown> = { a: [{ role: "user", text: "sobre entropia" }], b: [{ role: "assistant", text: "nada aqui" }], c: "lixo" };
    const r = acharNasConversas(["a", "b", "c", "d"], "entropia", (id) => { if (id === "d") throw new Error("x"); return guardado[id] as never; });
    expect([...r.keys()]).toEqual(["a"]); expect(acharNasConversas(["a"], "en", () => [{ text: "entropia" }]).size).toBe(0);
  });
});
