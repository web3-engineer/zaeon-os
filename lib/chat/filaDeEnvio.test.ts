import { describe, expect, it } from "vitest";
import { MAX_FILA, MAX_LETRAS_NA_FILA, entrarNaFila, filaEmTexto, podeEscoar, tirarDaFila, type ItemDaFila } from "./filaDeEnvio";

describe("fila de envio do chat", () => {
  it("entra no fim, na ordem; recusa vazia, repetida da última, longa demais e fila cheia", () => {
    let f: ItemDaFila[] = [];
    const por = (t: string, id: string) => { const r = entrarNaFila(f, t, id); f = r.fila; return r; };
    expect(por("  primeira ", "a").entrou).toBe(true); expect(por("   ", "x").motivo).toBe("vazio");
    expect(por("PRIMEIRA", "x").motivo).toBe("repetida"); expect(por("z".repeat(MAX_LETRAS_NA_FILA + 1), "x").motivo).toBe("longa");
    expect(por("segunda", "b").entrou).toBe(true); expect(por("primeira", "c").entrou).toBe(true);
    expect(f.map((i) => i.texto)).toEqual(["primeira", "segunda", "primeira"]); expect(f.length).toBe(MAX_FILA);
    expect(por("quarta", "d").motivo).toBe("cheia"); expect(f.length).toBe(MAX_FILA);
  });
  it("tirar uma não mexe nas outras, e a fila volta em um texto só", () => {
    const f = [{ id: "a", texto: "um" }, { id: "b", texto: "dois" }, { id: "c", texto: "três" }];
    expect(tirarDaFila(f, "b").map((i) => i.id)).toEqual(["a", "c"]); expect(tirarDaFila(f, "nada")).toEqual(f);
    expect(filaEmTexto(f)).toBe("um\n\ndois\n\ntrês"); expect(filaEmTexto([])).toBe("");
  });
  it("só escoa com o chat parado, a caixa vazia e a última resposta inteira", () => {
    const fila = [{ id: "a", texto: "próxima" }], ok = { role: "assistant", text: "Pronto." };
    expect(podeEscoar({ enviando: false, caixa: "", ultima: ok, fila })).toBe(true);
    expect(podeEscoar({ enviando: true, caixa: "", ultima: ok, fila })).toBe(false);
    expect(podeEscoar({ enviando: false, caixa: "a pergunta voltou", ultima: ok, fila })).toBe(false);
    expect(podeEscoar({ enviando: false, caixa: "", ultima: ok, fila: [] })).toBe(false);
    expect(podeEscoar({ enviando: false, caixa: "", ultima: { role: "user", text: "oi" }, fila })).toBe(false);
    expect(podeEscoar({ enviando: false, caixa: "", ultima: null, fila })).toBe(false);
    expect(podeEscoar({ enviando: false, caixa: "", ultima: { role: "assistant", text: "Não consegui responder agora. Tente de novo." }, fila })).toBe(false);
  });
});
