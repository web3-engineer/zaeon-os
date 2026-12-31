// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, waitFor } from "@testing-library/react";
import { BANCADA_DO_LED } from "@/lib/estudo/exemploLed";
import { CardDoPalcoCtx } from "./Ilustracao";
import Montagem from "./Montagem";

afterEach(cleanup);
const peca = (c: HTMLElement, id: string) => c.querySelector<HTMLElement>(`[data-na-bancada="${id}"]`)!;
const noCard = (card: { tipo: "texto" | "pergunta"; texto: string }) => render(<CardDoPalcoCtx.Provider value={{ card, indice: 0, total: 3 }}><Montagem dados={BANCADA_DO_LED} palco /></CardDoPalcoCtx.Provider>);

describe("Montagem (a bancada no palco)", () => {
  it("põe as peças de verdade do pacote, um fio por ligação e as ligações em palavras", async () => {
    const { container } = render(<Montagem dados={BANCADA_DO_LED} />);
    await waitFor(() => expect(container.querySelector("[data-fim='1']")).toBeTruthy());
    expect(container.querySelectorAll("[data-na-bancada]")).toHaveLength(6);
    expect(container.querySelector("wokwi-arduino-uno")).toBeTruthy();
    expect(container.querySelectorAll("wokwi-led")).toHaveLength(2);
    // a peça do pacote se desenhou mesmo (o pacote carregou e registrou os elementos)
    expect(container.querySelector("wokwi-led")!.shadowRoot?.querySelector("svg")).toBeTruthy();
    expect(container.querySelectorAll("figure > div svg g path[stroke^='#']")).toHaveLength(BANCADA_DO_LED.ligacoes.length);
    expect(container.querySelectorAll("ul.sr-only li")).toHaveLength(BANCADA_DO_LED.ligacoes.length);
    expect(peca(container, "r1").textContent).toBe("Resistor 220 Ω");
  });
  it("no card que fala de um passo, acende só as peças dele", () => {
    const { container } = noCard({ tipo: "texto", texto: "Por isso o pino 13 passa por um resistor de 220 ohms e só então chega ao anodo." });
    expect(peca(container, "led1").style.opacity).toBe("1");
    expect(peca(container, "r1").style.opacity).toBe("1");
    expect(peca(container, "led2").style.opacity).toBe("0.28");
    expect(peca(container, "btn").style.opacity).toBe("0.28");
  });
  it("em card que não é de nenhum passo, a bancada inteira fica acesa; na pergunta, sem os nomes", () => {
    const geral = noCard({ tipo: "texto", texto: "O Arduino Uno decide qual LED acende. Olhe a bancada inteira." });
    for (const p of BANCADA_DO_LED.pecas) expect(peca(geral.container, p.id).style.opacity).toBe("1");
    cleanup();
    const pergunta = noCard({ tipo: "pergunta", texto: "Por que há um resistor entre o pino 13 e o LED?" });
    expect(peca(pergunta.container, "r1").textContent).toBe("");
    expect(peca(pergunta.container, "r1").style.opacity).toBe("1");
  });
});
