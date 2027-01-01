// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { AvisoDeJanela } from "./AvisoDeJanela";

afterEach(cleanup);
const conversa = (n: number) => Array.from({ length: n }, (_, i) => ({ role: i % 2 ? "assistant" : "user", text: `m ${i}` }));
describe("aviso de conversa longa", () => {
  it("conversa que cabe inteira não mostra nada", () => { expect(render(<AvisoDeJanela mensagens={conversa(20)} />).container.innerHTML).toBe(""); });
  it("passando da janela, diz quantas são relidas e quantas ficaram só no roteiro", () => {
    const caixa = render(<AvisoDeJanela mensagens={conversa(34)} />).container.querySelector("[data-aviso-de-janela]") as HTMLDetailsElement, t = caixa.textContent!;
    expect(caixa.open).toBe(false); expect(caixa.querySelector("summary")!.textContent).toBe("Conversa longa: 20 mensagens antigas já não são relidas inteiras");
    expect(t).toContain("últimas 14 mensagens"); expect(t).toContain("Das 20 mais antigas"); expect(t).toContain("primeiro pedido inteiro");
  });
});
