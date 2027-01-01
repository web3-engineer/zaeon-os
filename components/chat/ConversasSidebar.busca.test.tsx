// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import ConversasSidebar from "./ConversasSidebar";
import type { Thread } from "@/lib/chat/threads";

vi.mock("@/components/estudo/useEstudoFlag", () => ({ useEstudoFlag: () => false }));
afterEach(cleanup);
const agora = Date.now(), t = (id: string, titulo: string): Thread => ({ id, titulo, criadaEm: agora - 1000 } as Thread);
const threads = [t("a", "Biologia"), t("b", "Química"), t("c", "História"), t("d", "Física"), t("e", "Fotossíntese em resumo")];
const guardado: Record<string, { role: string; text: string }[]> = { a: [{ role: "user", text: "oi" }, { role: "assistant", text: "A fotossíntese acontece nos cloroplastos." }], b: [{ role: "user", text: "tabela periódica" }] };
const monta = (mensagensDe?: (id: string) => { role: string; text: string }[]) => {
  const aoTrocar = vi.fn();
  render(<ConversasSidebar sala="estudos" threads={threads} ativa="b" aoTrocar={aoTrocar} aoCriar={() => {}} aoFechar={() => {}} aoRenomear={() => {}} mensagensDe={mensagensDe} />);
  return { aoTrocar, caixa: screen.getByRole("textbox") as HTMLInputElement };
};
describe("busca da barra de conversas dentro das mensagens", () => {
  it("acha pelo texto guardado (sem acento), mostra o trecho e abre a conversa ao clicar nele", () => {
    const lido = vi.fn((id: string) => guardado[id] ?? []), { aoTrocar, caixa } = monta(lido);
    expect(lido).not.toHaveBeenCalled(); expect(document.querySelector("[data-achado]")).toBeNull();
    fireEvent.change(caixa, { target: { value: "fotossintese" } });
    expect(screen.getByText("Biologia")).toBeTruthy(); expect(screen.getByText("Fotossíntese em resumo")).toBeTruthy(); expect(screen.queryByText("Química")).toBeNull();
    const achados = [...document.querySelectorAll("[data-achado]")]; expect(achados.map((x) => x.textContent)).toEqual(["Resposta: A fotossíntese acontece nos cloroplastos."]);
    fireEvent.click(achados[0]); expect(aoTrocar).toHaveBeenCalledWith("a");
    fireEvent.change(caixa, { target: { value: "" } }); expect(document.querySelector("[data-achado]")).toBeNull(); expect(screen.getByText("Química")).toBeTruthy();
  });
  it("com menos de 3 letras, ou sem as mensagens, vale só o título", () => {
    const lido = vi.fn((id: string) => guardado[id] ?? []), { caixa } = monta(lido);
    fireEvent.change(caixa, { target: { value: "ta" } }); expect(lido).not.toHaveBeenCalled(); expect(screen.queryByText("Química")).toBeNull();
    cleanup(); const { caixa: outra } = monta();
    fireEvent.change(outra, { target: { value: "cloroplastos" } }); expect(screen.queryByText("Biologia")).toBeNull(); expect(document.querySelector("[data-achado]")).toBeNull();
  });
});
