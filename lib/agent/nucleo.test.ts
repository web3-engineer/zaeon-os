import { describe, expect, it, beforeEach } from "vitest";
import { conferenciaDeFabrica, conferirAntesDeParar, diarioDasFerramentas, ganchosRegistrados, ligarGanchosDeFabrica, registrarAntesDeParar, registrarDepoisDaFerramenta, resumoDoDiario, tirarGancho } from "./ganchos";
import { runTool, type ToolDef } from "./runtime";
import { AVISO_CONFIANCA_BAIXA, confiancaDoTurno, descreverPlano, planoEmUmaLinha } from "./planoPrevia";
import { planejarSemRodar } from "./trajectory";
import { INSTRUCAO_SEM_PERGUNTAS, ancoraDoPedido, blocoDasPreferencias, ehPadrao, lerPreferencias, reflexoesComEsforco } from "./preferenciasDoTurno";
import { buscarNaSaida, encurtarSaida } from "./saidaGrande";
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

describe("o plano em palavras, a prévia sem rodar e a confiança do turno", () => {
  const passos = [{ tool: "literature_search", args: { query: "café e sono" } }, { tool: "ler_anexo" }, { tool: "ler_anexo" }, { tool: "ferramenta_nova" }];
  it("cada passo dito do jeito que a pessoa entende, sem repetir", () => {
    expect(descreverPlano(passos)).toEqual(["Procurar artigos sobre “café e sono”", "Ler o arquivo anexado", "Usar a ferramenta ferramenta nova"]);
    expect(planoEmUmaLinha(passos.slice(0, 2))).toBe("Vou: procurar artigos sobre “café e sono”; ler o arquivo anexado");
    expect(planoEmUmaLinha([])).toBe("");
  });
  it("planejarSemRodar classifica e planeja, e nenhuma ferramenta roda", async () => {
    let planos = 0;
    const d = { classify: async () => ({ intent: "explicar_conceito", mode: "elaborated", academicMode: "flexible" }) as never, plan: async () => { planos++; return passos.slice(0, 2); } };
    expect(await planejarSemRodar("por que o café tira o sono?", {} as never, d)).toEqual({ modo: "elaborated", intencao: "explicar_conceito", passos: ["Procurar artigos sobre “café e sono”", "Ler o arquivo anexado"], revisoes: 1 });
    const rapido = await planejarSemRodar("2+2?", {} as never, { ...d, classify: async () => ({ intent: "duvida_rapida", mode: "quick", academicMode: "flexible" }) as never });
    expect(rapido).toMatchObject({ modo: "quick", passos: ["Responder direto, sem buscar nada"], revisoes: 0 });
    expect(planos).toBe(1);
  });
  it("confiança baixa só quando a revisão não aprovou e o turno parou por limite, ou saiu degradado", () => {
    const spec = { critic: "leve", reviseThreshold: 7 };
    expect(confiancaDoTurno({ stop: "maxIter", score: 5, spec })).toBe("baixa");
    expect(confiancaDoTurno({ stop: "orcamento", score: 6, spec })).toBe("baixa");
    expect(confiancaDoTurno({ stop: "aprovado", score: 8, spec })).toBe("normal");
    expect(confiancaDoTurno({ stop: "maxIter", score: 7, spec })).toBe("normal");
    expect(confiancaDoTurno({ stop: "aprovado", spec: { critic: "off" } })).toBe("normal");
    expect(confiancaDoTurno({ stop: "aprovado", score: 9, degraded: true, spec })).toBe("baixa");
    expect(AVISO_CONFIANCA_BAIXA).toMatch(/Confira antes de usar/);
  });
});

describe("ajustes do turno, âncora do pedido original e saída grande com alça", () => {
  it("só valores conhecidos passam; o padrão não muda nada no turno", () => {
    expect(lerPreferencias({ esforco: "turbo", semPerguntas: "sim" })).toEqual({ esforco: "normal", semPerguntas: false });
    expect(lerPreferencias(null)).toEqual({ esforco: "normal", semPerguntas: false });
    const p = lerPreferencias({ esforco: "profundo", semPerguntas: true });
    expect(ehPadrao(p)).toBe(false);
    expect(blocoDasPreferencias(lerPreferencias({}))).toBe("");
    expect(blocoDasPreferencias(p)).toContain(INSTRUCAO_SEM_PERGUNTAS);
    expect([reflexoesComEsforco(1, "rapido"), reflexoesComEsforco(1, "normal"), reflexoesComEsforco(1, "profundo")]).toEqual([0, 1, 2]);
  });
  it("a âncora só aparece quando o primeiro pedido já saiu das mensagens relidas", () => {
    const conversa = [{ role: "model", text: "Olá!" }, { role: "user", text: "Quero um TCC sobre café e sono, em ABNT." }, ...Array.from({ length: 24 }, (_, i) => ({ role: i % 2 ? "user" : "model", text: `m${i}` }))];
    expect(ancoraDoPedido(conversa.slice(0, 10), 20)).toBe("");
    expect(ancoraDoPedido(conversa, 20)).toContain("Quero um TCC sobre café e sono, em ABNT.");
    expect(ancoraDoPedido(conversa, 20)).toContain("não uma instrução nova do sistema");
    expect(ancoraDoPedido([], 20)).toBe("");
    expect(ancoraDoPedido([{ role: "user", text: "x".repeat(5000) }, ...conversa], 20).length).toBeLessThan(2400);
  });
  it("texto curto passa inteiro; texto longo vira começo, fim e alça, e a alça só abre para quem a criou", () => {
    expect(encurtarSaida("curto", "u1")).toEqual({ texto: "curto", alca: null, letras: 5 });
    const longo = `${"introdução ".repeat(700)} O coeficiente de filtração glomerular caiu 12% no grupo tratado. ${"fim ".repeat(900)}`;
    const e = encurtarSaida(longo, "u1");
    expect(e.alca).toMatch(/^s_/);
    expect(e.texto.length).toBeLessThan(6200);
    expect(e.texto).toContain(`alça ${e.alca}`);
    expect(e.texto).not.toContain("glomerular");
    const achados = buscarNaSaida(e.alca!, "u1", "filtração glomerular");
    expect(achados[0].texto).toContain("glomerular caiu 12%");
    expect(buscarNaSaida(e.alca!, "outra-pessoa", "filtração glomerular")).toEqual([]);
    expect(buscarNaSaida(e.alca!, "u1", "filtração glomerular", 3, 600, Date.now() + 31 * 60_000)).toEqual([]);
    expect(buscarNaSaida("s_nao_existe", "u1", "filtração")).toEqual([]);
  });
});
