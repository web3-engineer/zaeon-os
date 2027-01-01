// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { VersoesCortadas } from "./VersoesCortadas";

afterEach(cleanup);
const versao = (em: number, p: string) => ({ em, mensagens: [{ de: "pessoa" as const, texto: p }, { de: "agente" as const, texto: `resposta a ${p}` }] });

describe("versões anteriores da conversa, na tela", () => {
  it("sem versão guardada não ocupa a tela", () => {
    expect(render(<VersoesCortadas versoes={[]} aoUsarPergunta={() => {}} aoEsquecer={() => {}} />).container.innerHTML).toBe("");
  });
  it("fechado por padrão, conta as versões e mostra as mensagens cortadas de cada uma", () => {
    const { container } = render(<VersoesCortadas versoes={[versao(2, "segunda pergunta"), versao(1, "primeira pergunta")]} aoUsarPergunta={() => {}} aoEsquecer={() => {}} />);
    const caixa = container.querySelector("[data-versoes-cortadas]") as HTMLDetailsElement;
    expect(caixa.open).toBe(false); expect(caixa.querySelector("summary")!.textContent).toBe("2 versões anteriores desta conversa");
    const itens = container.querySelectorAll("[data-versao]");
    expect(itens.length).toBe(2); expect((itens[0] as HTMLDetailsElement).open).toBe(false); expect(itens[0]!.querySelector("summary")!.textContent).toContain("segunda pergunta");
    expect([...itens[1]!.querySelectorAll("[data-de]")].map((x) => `${x.getAttribute("data-de")}|${x.textContent}`)).toEqual(["pessoa|Você: primeira pergunta", "agente|Resposta: resposta a primeira pergunta"]);
  });
  it("traz a pergunta antiga de volta, apaga quando pedido, e o singular está certo", () => {
    const usar = vi.fn(), esquecer = vi.fn();
    const { container } = render(<VersoesCortadas versoes={[versao(1, "a pergunta de antes")]} aoUsarPergunta={usar} aoEsquecer={esquecer} />);
    expect(container.querySelector("summary")!.textContent).toBe("1 versão anterior desta conversa");
    fireEvent.click(container.querySelector("[data-usar-pergunta]")!); expect(usar).toHaveBeenCalledWith("a pergunta de antes");
    fireEvent.click(container.querySelector("[data-esquecer-versoes]")!); expect(esquecer).toHaveBeenCalledTimes(1);
  });
  it("com resposta em curso o botão de trazer a pergunta fica desligado", () => {
    const { container } = render(<VersoesCortadas versoes={[versao(1, "p")]} ocupado aoUsarPergunta={() => {}} aoEsquecer={() => {}} />);
    expect((container.querySelector("[data-usar-pergunta]") as HTMLButtonElement).disabled).toBe(true);
  });
});
