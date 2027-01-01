// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { TrazerDeOutroAgente } from "./TrazerDeOutroAgente";

afterEach(cleanup);
const CHAVE = ["sk", "ant", "y".repeat(30)].join("-");
describe("trazer de outro agente, na tela", () => {
  it("começa fechado e sem plano; colar mostra o plano sem aplicar; aplicar entrega os ajustes novos e limpa o campo", () => {
    const aoMudar = vi.fn(); const { container } = render(<TrazerDeOutroAgente valor={{ esforco: "normal", semPerguntas: false }} aoMudar={aoMudar} />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(container.querySelector("[data-plano-de-migracao]")).toBeNull();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: `- Respostas curtas e diretas.\n- Always cite your sources.\n- Run \`npm test\` first.\n- token: ${CHAVE}` } });
    expect(aoMudar).not.toHaveBeenCalled();
    expect(screen.getByRole("status").textContent).toBe('1 linha entra em "Suas instruções para as respostas".Liga a regra: Sempre com fonte.2 linhas ficam de fora.');
    expect(container.textContent).toContain("Linha 2: Always cite your sources. → regra Sempre com fonte"); expect(container.textContent).toContain("Linha 4: (linha não mostrada)"); expect(container.querySelector("[data-plano-de-migracao]")!.textContent).not.toContain(CHAVE);
    fireEvent.click(screen.getByRole("button", { name: "Aplicar aos meus ajustes" }));
    expect(aoMudar).toHaveBeenCalledWith({ esforco: "normal", semPerguntas: false, regras: ["fontes"], instrucoes: "Respostas curtas e diretas." });
    expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe(""); expect(container.textContent).toMatch(/Aplicado\./);
  });
  it("sem nada a trazer, o botão fica desligado e a tela diz por quê", () => {
    const aoMudar = vi.fn(); render(<TrazerDeOutroAgente valor={{ esforco: "normal", semPerguntas: false }} aoMudar={aoMudar} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Use git rebase always." } });
    expect(screen.getByRole("status").textContent).toMatch(/Nada do que foi colado é jeito de responder/); expect((screen.getByRole("button", { name: "Aplicar aos meus ajustes" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
