// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import EstudarVideoPelaTranscricao from "./EstudarVideoPelaTranscricao";

afterEach(cleanup);
const T = "0:01\nHoje vamos falar de fotossíntese\n0:05\nA planta usa luz e água\n1:10\nO cloroplasto é onde tudo acontece";
describe("estudar um vídeo pela transcrição, na tela", () => {
  it("começa fechada; lê os trechos, busca, prende nota ao minuto, copia a pergunta com o trecho e as notas com link", async () => {
    const escrito: string[] = []; Object.assign(navigator, { clipboard: { writeText: vi.fn(async (t: string) => { escrito.push(t); }) } });
    const { container } = render(<EstudarVideoPelaTranscricao />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(screen.queryByRole("status")).toBeNull();
    fireEvent.change(screen.getByLabelText(/^Transcrição com os tempos/), { target: { value: "texto sem tempo" } }); expect(screen.getByRole("alert").textContent).toMatch(/^Não achei nenhum tempo/);
    fireEvent.change(screen.getByLabelText(/^Transcrição com os tempos/), { target: { value: T } });
    expect(screen.getByRole("status").textContent).toBe("3 falas em 2 trechos, até 1:10."); expect(container.querySelectorAll("[data-trechos] li")).toHaveLength(2); expect(container.querySelector("[data-trechos] a")).toBeNull();
    fireEvent.change(screen.getByLabelText(/^Endereço no YouTube/), { target: { value: "https://youtu.be/dQw4w9WgXcQ" } });
    expect(container.querySelector("[data-trechos] a")!.getAttribute("href")).toBe("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1s");
    fireEvent.change(screen.getByLabelText(/^Buscar na transcrição/), { target: { value: "cloroplasto" } });
    expect(container.querySelector("[data-achados]")!.textContent).toBe("1 trecho com o termo."); expect(container.querySelectorAll("[data-trechos] li")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Escolher o minuto 1:10" }));
    fireEvent.change(screen.getByLabelText("Nota ou dúvida em 1:10"), { target: { value: "o que é cloroplasto?" } });
    fireEvent.click(screen.getByRole("button", { name: "Copiar como pergunta para o chat" }));
    await waitFor(() => expect(escrito).toHaveLength(1)); expect(escrito[0]).toContain("por volta de 1:10, é dito:\n“O cloroplasto é onde tudo acontece”\n\nMinha dúvida: o que é cloroplasto?");
    fireEvent.click(screen.getByRole("button", { name: "Guardar como nota" }));
    expect(container.querySelector("[data-notas] li")!.textContent).toBe("1:10o que é cloroplasto?apagar"); expect((screen.getByLabelText("Nota ou dúvida em 1:10") as HTMLTextAreaElement).value).toBe("");
    fireEvent.click(screen.getByRole("button", { name: "Copiar as notas" }));
    await waitFor(() => expect(escrito).toHaveLength(2)); expect(escrito[1]).toBe("# Notas do vídeo\n\n## [1:10](https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=70s)\n\no que é cloroplasto?\n\n> O cloroplasto é onde tudo acontece\n");
    fireEvent.click(screen.getByRole("button", { name: "Apagar a nota de 1:10" })); expect(container.querySelector("[data-notas]")).toBeNull();
  });
});
