// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AvisoDeSegredo } from "./AvisoDeSegredo";
import { varrerSegredos } from "@/lib/agent/memory-segredos";

afterEach(cleanup);
const chaveFalsa = "sk-" + "ant-" + "abcdefghij0123456789ABCD";   // montada aqui; não é chave de ninguém
describe("aviso de segredo na caixa de mensagem", () => {
  it("texto comum, e-mail, telefone e CPF não disparam", () => {
    const { container } = render(<AvisoDeSegredo texto={"Oi, meu e-mail é fulano@exemplo.com e o telefone (85) 99999-0000. Explica limites?"} aoTrocar={() => {}} />);
    expect(container.innerHTML).toBe("");
  });
  it("chave e senha disparam; tirar troca só o segredo e deixa o resto, e-mail inclusive", () => {
    const aoTrocar = vi.fn(), texto = `Por que dá 401? Uso ${chaveFalsa} e a senha: tr0ub4dor&3 com o e-mail fulano@exemplo.com`;
    render(<AvisoDeSegredo texto={texto} aoTrocar={aoTrocar} />);
    expect(screen.getByRole("alert").textContent).toContain("A mensagem parece ter uma chave de acesso e uma senha.");
    fireEvent.click(screen.getByRole("button", { name: "Tirar da mensagem" }));
    expect(aoTrocar).toHaveBeenCalledWith("Por que dá 401? Uso [chave removida] e a senha: [senha removida] com o e-mail fulano@exemplo.com");
  });
  it("o filtro limitado a tipos não mexe nos outros; sem limite segue como era", () => {
    const t = `${chaveFalsa} fulano@exemplo.com`;
    expect(varrerSegredos(t, ["chave"])).toEqual({ limpo: "[chave removida] fulano@exemplo.com", achados: ["chave"] }); expect(varrerSegredos(t)).toEqual({ limpo: "[chave removida] [e-mail removido]", achados: ["chave", "email"] });
  });
});
