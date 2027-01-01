// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AfiarPedido } from "./AfiarPedido";

afterEach(cleanup);
describe("afiar o pedido, na tela", () => {
  it("começa fechado; mostra só os pontos que faltam; põe as respostas no pedido sem enviar", () => {
    const aoTrocar = vi.fn();
    const { container, rerender } = render(<AfiarPedido pedido="Faça uma tabela comparando mitose e meiose" aoTrocar={aoTrocar} />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(screen.getByRole("status").textContent).toBe("O pedido não diz 4 de 5 pontos que costumam mudar a resposta.");
    expect([...container.querySelectorAll("[data-ponto]")].map((i) => i.getAttribute("data-ponto"))).toEqual(["quem", "paraque", "tamanho", "fontes"]);
    const botao = screen.getByRole("button", { name: "Pôr no pedido" }) as HTMLButtonElement; expect(botao.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Para quem é e em que nível"), { target: { value: "turma do 1º ano" } }); fireEvent.change(screen.getByLabelText("De que tamanho"), { target: { value: "uma página" } });
    expect(botao.disabled).toBe(false); fireEvent.click(botao);
    expect(aoTrocar).toHaveBeenCalledWith("Faça uma tabela comparando mitose e meiose\n\nPara quem: turma do 1º ano\nTamanho: uma página"); expect(container.querySelector("[aria-live]")!.textContent).toBe("Pedido trocado na caixa de mensagem. Nada foi enviado.");
    rerender(<AfiarPedido pedido={aoTrocar.mock.calls[0][0]} aoTrocar={aoTrocar} />);
    expect([...container.querySelectorAll("[data-ponto]")].map((i) => i.getAttribute("data-ponto"))).toEqual(["paraque", "fontes"]); expect((screen.getByLabelText("Para que você vai usar") as HTMLInputElement).value).toBe("");
  });
  it("sem pedido só pede o pedido; com tudo dito não mostra campo; avisa pedido curto", () => {
    const { container, rerender } = render(<AfiarPedido pedido="" aoTrocar={() => {}} />);
    expect(screen.getByRole("status").textContent).toBe("Escreva o pedido na caixa de mensagem para eu olhar."); expect(container.querySelector("[data-ponto]")).toBeNull(); expect(screen.queryByRole("button")).toBeNull();
    rerender(<AfiarPedido pedido="me ajuda" aoTrocar={() => {}} />); expect(container.querySelector("[data-avisos]")!.textContent).toBe("O pedido tem só 2 palavras: quase tudo vai ser suposto.");
    rerender(<AfiarPedido pedido="Sou aluna do 2º ano e preciso apresentar um seminário: explique a fotossíntese em tópicos, em até 200 palavras, com referências." aoTrocar={() => {}} />);
    expect(screen.getByRole("status").textContent).toBe("O pedido já diz os cinco pontos que eu procuro."); expect(container.querySelector("[data-ponto]")).toBeNull();
  });
});
