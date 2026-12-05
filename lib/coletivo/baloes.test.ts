import { describe, expect, it, vi } from "vitest";
import { comEventoVoz, comMensagem, criarLote, semPessoa, textoDoBalao, vivos } from "./baloes";

describe("balões de fala", () => {
  it("a última mensagem de cada um vira o balão dele por 8 s; agente tem chave própria", () => {
    let b = comMensagem({}, { autorTipo: "humano", autorId: "u1", autorNome: "Ana", texto: "oi" }, 1000);
    b = comMensagem(b, { autorTipo: "humano", autorId: "u1", autorNome: "Ana", texto: "pronto" }, 2000);
    b = comMensagem(b, { autorTipo: "agente", autorId: "examiner", autorNome: "Examiner", texto: "Ana, pergunta 1" }, 2000);
    b = comMensagem(b, { autorTipo: "sistema", autorId: "x", texto: "saiu" }, 2000);
    expect(Object.keys(b).sort()).toEqual(["agente:examiner", "u1"]);
    expect(b.u1).toEqual({ texto: "pronto", ate: 10_000, nome: "Ana" });
    expect(Object.keys(vivos(b, 10_001))).toEqual([]);
  });
  it("texto do balão: uma linha, sem markdown, com reticências", () => {
    expect(textoDoBalao("**Ana**, olhe\n\n```js\nx()\n```")).toBe("Ana, olhe [código]");
    expect(textoDoBalao("a".repeat(300))).toHaveLength(160);
  });
});

describe("quem está no áudio", () => {
  const vazio = { naVoz: [], mic: [] };
  it("alguém entra: entra na lista; eu no áudio respondo UMA vez (eco não responde)", () => {
    const a = comEventoVoz(vazio, { userId: "u2", on: true, mic: false }, "u1", true);
    expect(a).toEqual({ estado: { naVoz: ["u2"], mic: [] }, responder: true });
    expect(comEventoVoz(vazio, { userId: "u2", on: true, mic: false, eco: true }, "u1", true).responder).toBe(false);
    expect(comEventoVoz(vazio, { userId: "u2", on: true, mic: false }, "u1", false).responder).toBe(false);
    expect(comEventoVoz(a.estado, { userId: "u2", on: true, mic: true }, "u1", true)).toEqual({ estado: { naVoz: ["u2"], mic: ["u2"] }, responder: false });
  });
  it("sair do áudio ou da sala tira das listas; o meu próprio aviso é ignorado", () => {
    const s = { naVoz: ["u2"], mic: ["u2"] };
    expect(comEventoVoz(s, { userId: "u2", on: false, mic: false }, "u1", true).estado).toEqual({ naVoz: [], mic: [] });
    expect(semPessoa(s, "u2")).toEqual({ naVoz: [], mic: [] });
    expect(comEventoVoz(s, { userId: "u1", on: false, mic: false }, "u1", true).estado).toBe(s);
  });
});

describe("criarLote", () => {
  it("junta por destinatário e manda depois de 120 ms", () => {
    vi.useFakeTimers();
    const enviar = vi.fn();
    const l = criarLote(enviar);
    l.por("u2", { c: 1 }); l.por("u2", { c: 2 }); l.por("u3", { d: 1 });
    expect(enviar).not.toHaveBeenCalled();
    vi.advanceTimersByTime(130);
    expect(enviar).toHaveBeenCalledWith("u2", [{ c: 1 }, { c: 2 }]);
    expect(enviar).toHaveBeenCalledWith("u3", [{ d: 1 }]);
    vi.useRealTimers();
  });
});
