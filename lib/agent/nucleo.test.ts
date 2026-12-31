import { describe, expect, it, beforeEach } from "vitest";
import { conferenciaDeFabrica, conferirAntesDeParar, diarioDasFerramentas, ganchosRegistrados, ligarGanchosDeFabrica, registrarAntesDeParar, registrarDepoisDaFerramenta, resumoDoDiario, tirarGancho } from "./ganchos";
import { runTool, type ToolDef } from "./runtime";
import { listaDePassos, recadoDoUso, usoDaConversa } from "./tarefas";

describe("lista de passos do turno", () => {
  const ev = [{ fase: "plan", rotulo: "Planejando" }, { fase: "modelo", rotulo: "qwen3" }, { fase: "gather", rotulo: "Buscando fontes" }, { fase: "gather", rotulo: " Buscando  fontes " }, { fase: "previa", rotulo: "A res" }, { fase: "draft", rotulo: "Escrevendo" }];
  it("ordem de chegada, sem repetir o mesmo passo seguido, sem os eventos de modelo e de prévia", () => {
    expect(listaDePassos(ev)).toEqual([{ rotulo: "Planejando", estado: "feito" }, { rotulo: "Buscando fontes", estado: "feito" }, { rotulo: "Escrevendo", estado: "fazendo" }]);
    expect(listaDePassos(ev, true).every((p) => p.estado === "feito")).toBe(true);
    expect(listaDePassos([])).toEqual([]);
  });
});

describe("uso da conversa", () => {
  it("só as últimas 20 mensagens contam; avisa a partir de 60% e diz o que ficou de fora", () => {
    expect(usoDaConversa(["oi", "olá"])).toEqual({ parte: 0, nivel: "folga", mensagensForaDaVista: 0 });
    expect(recadoDoUso(usoDaConversa(["oi"]))).toBeNull();
    const cheia = usoDaConversa(Array(10).fill("x".repeat(6000)));
    expect(cheia).toMatchObject({ parte: 0.63, nivel: "cheia" });
    expect(recadoDoUso(cheia)).toBe("Esta conversa já ocupa 63% do que a IA lê de uma vez.");
    const longa = usoDaConversa(Array(25).fill("x".repeat(5000)));
    expect(longa).toMatchObject({ parte: 1, nivel: "estourada", mensagensForaDaVista: 5 });
    expect(recadoDoUso(longa)).toBe("Esta conversa está no limite do que a IA lê de uma vez. As 5 mensagens mais antigas já não são relidas. Uma conversa nova responde melhor.");
    expect(recadoDoUso(usoDaConversa(Array(22).fill("oi")))).toBe("As 2 mensagens mais antigas já não são relidas.");
  });
});

describe("ganchos do agente", () => {
  const def = (run: ToolDef["run"]): ToolDef => ({ name: "teste_gancho", description: "", runtime: "ts", risk: "read", run } as unknown as ToolDef);
  beforeEach(() => { tirarGancho("espia"); tirarGancho("quebrado"); ligarGanchosDeFabrica(); });
  it("o runtime avisa depois de cada ferramenta, com sucesso ou falha, e o diário guarda por pessoa", async () => {
    const vistos: string[] = [];
    registrarDepoisDaFerramenta("espia", (u) => { vistos.push(`${u.ferramenta}:${u.ok}:${u.codigo ?? ""}`); });
    registrarDepoisDaFerramenta("quebrado", () => { throw new Error("gancho com defeito"); });
    const antes = diarioDasFerramentas("u-gancho").length;
    expect((await runTool(def(async () => ({ ok: true, provenance: {} })), {}, { userId: "u-gancho" } as never)).ok).toBe(true);
    expect((await runTool(def(async () => { throw new Error("caiu"); }), {}, { userId: "u-gancho" } as never)).ok).toBe(false);
    expect(vistos).toEqual(["teste_gancho:true:", "teste_gancho:false:tool_error"]);
    const meu = diarioDasFerramentas("u-gancho");
    expect(meu.length - antes).toBe(2);
    expect(meu[0].ok).toBe(false);
    expect(diarioDasFerramentas("outra-pessoa").some((u) => u.userId === "u-gancho")).toBe(false);
    expect(resumoDoDiario(meu.slice(0, 2))[0]).toMatchObject({ ferramenta: "teste_gancho", vezes: 2, falhas: 1 });
    expect(ganchosRegistrados().depois).toContain("diario");
  });
  it("antes de parar: a conferência de fábrica e um gancho que lança não derruba", async () => {
    expect(conferenciaDeFabrica({ texto: "  ", fontes: 0 })).toBe("A resposta saiu vazia.");
    expect(conferenciaDeFabrica({ texto: "Uma resposta inteira.", fontes: 0, pediuFonte: true })).toBe("A pessoa pediu fonte e a resposta não traz nenhuma.");
    expect(conferenciaDeFabrica({ texto: `${"a".repeat(220)},`, fontes: 1 })).toBe("A resposta parece cortada no meio.");
    expect(conferenciaDeFabrica({ texto: "Uma resposta inteira.", fontes: 0 })).toBeNull();
    registrarAntesDeParar("quebrado", () => { throw new Error("x"); });
    expect(await conferirAntesDeParar({ texto: "", fontes: 0 })).toEqual([{ gancho: "conferencia", problema: "A resposta saiu vazia." }]);
  });
});
