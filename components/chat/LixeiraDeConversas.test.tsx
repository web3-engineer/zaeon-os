// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { LixeiraDeConversas } from "./LixeiraDeConversas";
import { jogarNaLixeira, listarLixeira } from "@/lib/chat/lixeira";
import { ESCOPO_PESQUISA as E, type Armazem } from "@/lib/chat/threads";

const armazem = (): Armazem => { const m = new Map<string, string>(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: (k) => { m.delete(k); } }; };
const t = (id: string) => ({ id, titulo: `Conversa ${id}`, criadaEm: 1, tocadaEm: 1 });

describe("lixeira das conversas na tela", () => {
  it("vazia não aparece", () => {
    const { container } = render(<LixeiraDeConversas armazem={armazem()} escopo={E} versao={0} aoRestaurar={() => true} />);
    expect(container.innerHTML).toBe("");
  });
  it("traz de volta, apaga de vez e avisa quando não coube", () => {
    const a = armazem();
    jogarNaLixeira(a, E, t("a"), [{ text: "1" }, { text: "2" }]);
    jogarNaLixeira(a, E, t("b"), [{ text: "1" }]);
    const volta = vi.fn().mockReturnValueOnce(false).mockReturnValue(true);
    render(<LixeiraDeConversas armazem={a} escopo={E} versao={1} aoRestaurar={volta} />);
    expect(screen.getByText("Lixeira (2)")).toBeTruthy();
    expect(screen.getByText("2 mensagens, some em 30 dias")).toBeTruthy();
    const voltar = () => screen.getAllByRole("button", { name: "Trazer de volta" });
    fireEvent.click(voltar()[0]);
    expect(screen.getByRole("status").textContent).toContain("Não coube");
    expect(listarLixeira(a, E)).toHaveLength(2);
    fireEvent.click(voltar()[0]);
    expect(volta).toHaveBeenLastCalledWith(expect.objectContaining({ thread: expect.objectContaining({ titulo: expect.stringContaining("Conversa") }) }));
    expect(screen.getByText("Lixeira (1)")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Apagar de vez" }));
    expect(listarLixeira(a, E)).toEqual([]);
    expect(screen.queryByText(/Lixeira/)).toBeNull();
  });
});
