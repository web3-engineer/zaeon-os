// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AjustesDoTurno } from "./AjustesDoTurno";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
describe("ajustes do turno, na tela", () => {
  it("mostra o que está fora do padrão e avisa a mudança", () => {
    const aoMudar = vi.fn();
    render(<AjustesDoTurno valor={{ esforco: "profundo", semPerguntas: true }} aoMudar={aoMudar} pedido="" sala="pesquisa" />);
    expect(screen.getByText("Ajustes: profundo, sem perguntas")).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Não me faça perguntas de volta"));
    expect(aoMudar).toHaveBeenCalledWith({ esforco: "profundo", semPerguntas: false });
    expect((screen.getByRole("button", { name: "O que você faria?" }) as HTMLButtonElement).disabled).toBe(true);
  });
  it("o registro da resposta: escolher mostra a explicação e o resumo; voltar ao livre tira o campo", () => {
    const aoMudar = vi.fn();
    const { rerender, container } = render(<AjustesDoTurno valor={{ esforco: "normal", semPerguntas: false }} aoMudar={aoMudar} pedido="" sala="pesquisa" />);
    const sel = container.querySelector("select[data-registro]") as HTMLSelectElement;
    expect(sel.value).toBe("livre"); expect(container.querySelector("[data-registro-explica]")).toBeNull(); expect(screen.getByText("Ajustes")).toBeTruthy();
    fireEvent.change(sel, { target: { value: "verbete" } });
    expect(aoMudar).toHaveBeenLastCalledWith({ esforco: "normal", semPerguntas: false, registro: "verbete" });
    rerender(<AjustesDoTurno valor={{ esforco: "normal", semPerguntas: false, registro: "verbete" }} aoMudar={aoMudar} pedido="" sala="pesquisa" />);
    expect(screen.getByText("Ajustes: verbete de enciclopédia")).toBeTruthy(); expect(container.querySelector("[data-registro-explica]")!.textContent).toMatch(/artigo de enciclopédia/);
    fireEvent.change(container.querySelector("select[data-registro]")!, { target: { value: "livre" } });
    expect(aoMudar).toHaveBeenLastCalledWith({ esforco: "normal", semPerguntas: false });
  });
  it("tamanho da pesquisa: escolher grava, mostra o orçamento e entra no resumo; voltar ao livre tira o campo", () => {
    const aoMudar = vi.fn();
    const { rerender, container } = render(<AjustesDoTurno valor={{ esforco: "normal", semPerguntas: false }} aoMudar={aoMudar} pedido="" sala="pesquisa" />);
    const sel = container.querySelector("select[data-alcance]") as HTMLSelectElement;
    expect(sel.value).toBe("livre"); expect([...sel.options].map((o) => o.textContent)).toEqual(["Livre", "Resposta rápida", "Resposta detalhada", "Relatório", "Estudo longo"]); expect(container.querySelector("[data-alcance-explica]")).toBeNull();
    fireEvent.change(sel, { target: { value: "relatorio" } });
    expect(aoMudar).toHaveBeenLastCalledWith({ esforco: "normal", semPerguntas: false, alcance: "relatorio" });
    rerender(<AjustesDoTurno valor={{ esforco: "normal", semPerguntas: false, alcance: "relatorio" }} aoMudar={aoMudar} pedido="" sala="pesquisa" />);
    expect(screen.getByText("Ajustes: relatório")).toBeTruthy(); expect(container.querySelector("[data-alcance-explica]")!.textContent).toBe("Pelo menos 8 fontes distintas, de 900 a 1800 palavras, 5 seções ou mais. É um pedido ao agente, não um teto: se as buscas não renderem, ele avisa no fim o que ficou abaixo.");
    fireEvent.change(container.querySelector("select[data-alcance]")!, { target: { value: "livre" } });
    expect(aoMudar).toHaveBeenLastCalledWith({ esforco: "normal", semPerguntas: false });
  });
  it("estilo da aula: só aparece com ensinar; escolher grava e explica; trocar o registro tira o estilo", () => {
    const aoMudar = vi.fn();
    const { rerender, container } = render(<AjustesDoTurno valor={{ esforco: "normal", semPerguntas: false, registro: "analisa" }} aoMudar={aoMudar} pedido="" sala="pesquisa" />);
    expect(container.querySelector("select[data-aula]")).toBeNull();
    rerender(<AjustesDoTurno valor={{ esforco: "normal", semPerguntas: false, registro: "ensina" }} aoMudar={aoMudar} pedido="" sala="pesquisa" />);
    const sel = container.querySelector("select[data-aula]") as HTMLSelectElement; expect(sel.value).toBe("livre"); expect([...sel.options].map((o) => o.textContent)).toEqual(["Do jeito de sempre", "Aula expositiva", "Oficina", "Diálogo com perguntas", "Prática de ofício"]);
    expect(container.querySelector("[data-aula-explica]")).toBeNull();
    fireEvent.change(sel, { target: { value: "oficina" } }); expect(aoMudar).toHaveBeenLastCalledWith({ esforco: "normal", semPerguntas: false, registro: "ensina", aula: "oficina" });
    rerender(<AjustesDoTurno valor={{ esforco: "normal", semPerguntas: false, registro: "ensina", aula: "oficina" }} aoMudar={aoMudar} pedido="" sala="pesquisa" />);
    expect(container.querySelector("[data-aula-explica]")!.textContent).toMatch(/um exercício por vez/); expect(screen.getByText("Ajustes: ensinar (oficina)")).toBeTruthy();
    fireEvent.change(container.querySelector("select[data-aula]")!, { target: { value: "livre" } }); expect(aoMudar).toHaveBeenLastCalledWith({ esforco: "normal", semPerguntas: false, registro: "ensina" });
    fireEvent.change(container.querySelector("select[data-registro]")!, { target: { value: "analisa" } }); expect(aoMudar).toHaveBeenLastCalledWith({ esforco: "normal", semPerguntas: false, registro: "analisa" });
  });
  it("regras sempre ligadas: marcar liga, desmarcar a última tira o campo, e o resumo conta", () => {
    const aoMudar = vi.fn();
    const { rerender, container } = render(<AjustesDoTurno valor={{ esforco: "normal", semPerguntas: false }} aoMudar={aoMudar} pedido="" sala="pesquisa" />);
    const caixa = (nome: string) => screen.getByLabelText(nome) as HTMLInputElement;
    expect(container.querySelectorAll("[data-pacotes-de-regras] input[type=checkbox]").length).toBe(7);
    fireEvent.click(caixa("Unidades do SI"));
    expect(aoMudar).toHaveBeenLastCalledWith({ esforco: "normal", semPerguntas: false, regras: ["si"] });
    rerender(<AjustesDoTurno valor={{ esforco: "normal", semPerguntas: false, regras: ["si"] }} aoMudar={aoMudar} pedido="" sala="pesquisa" />);
    expect(screen.getByText("Ajustes: 1 regra ligada")).toBeTruthy(); expect(caixa("Unidades do SI").checked).toBe(true);
    fireEvent.click(caixa("Citações em ABNT"));
    expect(aoMudar).toHaveBeenLastCalledWith({ esforco: "normal", semPerguntas: false, regras: ["abnt", "si"] });
    fireEvent.click(caixa("Unidades do SI"));
    expect(aoMudar).toHaveBeenLastCalledWith({ esforco: "normal", semPerguntas: false });
  });
  it("o que você faria: pede o plano e mostra os passos, sem rodar nada", async () => {
    const f = vi.fn(async () => ({ ok: true, json: async () => ({ passos: ["Procurar artigos sobre “café”", "Ler o arquivo anexado"], revisoes: 1 }) }));
    vi.stubGlobal("fetch", f);
    render(<AjustesDoTurno valor={{ esforco: "normal", semPerguntas: false }} aoMudar={() => {}} pedido="por que o café tira o sono?" sala="pesquisa" />);
    fireEvent.click(screen.getByRole("button", { name: "O que você faria?" }));
    await waitFor(() => expect(screen.getByText("Ler o arquivo anexado")).toBeTruthy());
    expect(screen.getByText("Depois, até 1 revisão da resposta.")).toBeTruthy();
    expect(JSON.parse((f.mock.calls[0] as any)[1].body)).toEqual({ prompt: "por que o café tira o sono?", surface: "pesquisa" });
  });
  it("“Não buscar na internet”: liga, aparece no resumo dos ajustes e desliga sem deixar a chave para trás", () => {
    const aoMudar = vi.fn();
    const { rerender, container } = render(<AjustesDoTurno valor={{ esforco: "normal", semPerguntas: false }} aoMudar={aoMudar} pedido="" sala="pesquisa" />);
    const caixa = () => container.querySelector("[data-sem-internet]") as HTMLInputElement;
    expect(caixa().checked).toBe(false); fireEvent.click(caixa());
    expect(aoMudar).toHaveBeenLastCalledWith({ esforco: "normal", semPerguntas: false, semInternet: true });
    rerender(<AjustesDoTurno valor={{ esforco: "normal", semPerguntas: false, semInternet: true }} aoMudar={aoMudar} pedido="" sala="pesquisa" />);
    expect(container.querySelector("summary")!.textContent).toBe("Ajustes: sem internet"); expect(caixa().checked).toBe(true);
    fireEvent.click(caixa()); expect(aoMudar).toHaveBeenLastCalledWith({ esforco: "normal", semPerguntas: false });
  });
  it("instruções só desta conversa: o campo aparece quando há conversa aberta, avisa a mudança e marca o resumo", () => {
    const aoMudarDaConversa = vi.fn();
    const { container, rerender } = render(<AjustesDoTurno valor={{ esforco: "normal", semPerguntas: false }} aoMudar={() => {}} pedido="" sala="pesquisa" />);
    expect(container.querySelector("[data-instrucoes-da-conversa]")).toBeNull();
    rerender(<AjustesDoTurno valor={{ esforco: "normal", semPerguntas: false }} aoMudar={() => {}} daConversa="" aoMudarDaConversa={aoMudarDaConversa} pedido="" sala="pesquisa" />);
    const caixa = container.querySelector("[data-instrucoes-da-conversa]") as HTMLDetailsElement;
    expect(caixa.open).toBe(false); expect(container.querySelector("[data-marca-da-conversa]")).toBeNull();
    fireEvent.change(container.querySelector("[data-campo-da-conversa]")!, { target: { value: "Em inglês." } });
    expect(aoMudarDaConversa).toHaveBeenCalledWith("Em inglês.");
    rerender(<AjustesDoTurno valor={{ esforco: "normal", semPerguntas: false }} aoMudar={() => {}} daConversa="Em inglês." aoMudarDaConversa={aoMudarDaConversa} pedido="" sala="pesquisa" />);
    expect(container.querySelector("[data-marca-da-conversa]")!.textContent).toContain("com instruções desta conversa"); expect(caixa.textContent).toContain("10 de 300 letras");
  });
  it("mudar o plano antes de mandar: a pessoa reescreve os passos e o plano dela vai para a caixa de mensagem, embaixo do pedido", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ passos: ["Procurar artigos", "Ler o arquivo anexado"], revisoes: 0 }) })));
    const aoTrocarPedido = vi.fn();
    const { container, rerender } = render(<AjustesDoTurno valor={{ esforco: "normal", semPerguntas: false }} aoMudar={() => {}} pedido="por que o café tira o sono?" sala="pesquisa" />);
    fireEvent.click(screen.getByRole("button", { name: "O que você faria?" }));
    await waitFor(() => expect(screen.getByText("Ler o arquivo anexado")).toBeTruthy());
    expect(container.querySelector("[data-mudar-plano]")).toBeNull();   // sem caixa de mensagem para receber, não oferece
    rerender(<AjustesDoTurno valor={{ esforco: "normal", semPerguntas: false }} aoMudar={() => {}} aoTrocarPedido={aoTrocarPedido} pedido="por que o café tira o sono?" sala="pesquisa" />);
    const caixa = container.querySelector("[data-mudar-plano]") as HTMLDetailsElement, campo = () => container.querySelector("[data-plano-editado]") as HTMLTextAreaElement;
    expect(caixa.open).toBe(false); expect(campo().value).toBe("1. Procurar artigos\n2. Ler o arquivo anexado"); expect(container.querySelector("[data-desfazer-plano]")).toBeNull();
    fireEvent.change(campo(), { target: { value: "Ler o arquivo anexado\nResponder em três linhas" } });
    expect(container.querySelector("[data-desfazer-plano]")).toBeTruthy();
    fireEvent.click(container.querySelector("[data-por-plano]")!);
    expect(aoTrocarPedido).toHaveBeenCalledWith("por que o café tira o sono?\n\nSiga este plano, nesta ordem, e diga no fim se algum passo não pôde ser feito:\n1. Ler o arquivo anexado\n2. Responder em três linhas");
    expect(caixa.querySelector("[role=status]")!.textContent).toMatch(/está na caixa de mensagem/);
    fireEvent.change(campo(), { target: { value: "   " } }); expect((container.querySelector("[data-por-plano]") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(container.querySelector("[data-desfazer-plano]")!); expect(campo().value).toBe("1. Procurar artigos\n2. Ler o arquivo anexado");
  });
});

describe("ajuste “Só consultar”", () => {
  it("a caixa liga e desliga o modo, e o resumo dos ajustes mostra", () => {
    const aoMudar = vi.fn();
    const { container, rerender } = render(<AjustesDoTurno valor={{ esforco: "normal", semPerguntas: false }} aoMudar={aoMudar} pedido="" sala="pesquisa" />);
    const caixa = container.querySelector("input[data-so-consulta]") as HTMLInputElement;
    expect(caixa.checked).toBe(false);
    fireEvent.click(caixa);
    expect(aoMudar).toHaveBeenLastCalledWith({ esforco: "normal", semPerguntas: false, soConsulta: true });
    rerender(<AjustesDoTurno valor={{ esforco: "normal", semPerguntas: false, soConsulta: true }} aoMudar={aoMudar} pedido="" sala="pesquisa" />);
    expect(container.querySelector("summary")?.textContent).toContain("só consulta");
    fireEvent.click(container.querySelector("input[data-so-consulta]")!);
    expect(aoMudar).toHaveBeenLastCalledWith({ esforco: "normal", semPerguntas: false });
  });
});
