// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import MarcarImagem from "./MarcarImagem";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const PNG = "data:image/png;base64,iVBORw0KGgo=";
function prepararLeitura(url: string) {
  vi.stubGlobal("FileReader", class { result: string | null = null; onload: null | (() => void) = null; onerror: null | (() => void) = null; readAsDataURL() { this.result = url; queueMicrotask(() => this.onload?.()); } });
  vi.stubGlobal("Image", class { naturalWidth = 800; naturalHeight = 400; onload: null | (() => void) = null; onerror: null | (() => void) = null; set src(_v: string) { queueMicrotask(() => this.onload?.()); } });
}
describe("marcar uma imagem, na tela", () => {
  it("começa fechada e sem quadro; abre a imagem, põe ponto e seta, rotula, tira e renumera", async () => {
    prepararLeitura(PNG);
    const { container } = render(<MarcarImagem />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(container.querySelector("[data-quadro]")).toBeNull();
    fireEvent.change(screen.getByLabelText("Imagem"), { target: { files: [new File(["x"], "a.png", { type: "image/png" })] } });
    await waitFor(() => expect(container.querySelector("[data-quadro]")).not.toBeNull());
    expect(screen.getByRole("status").textContent).toBe("Nenhuma marca ainda. Toque na imagem para pôr a primeira."); expect((screen.getByRole("button", { name: "Baixar a figura" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Pôr um ponto no centro" }));
    expect(screen.getByRole("status").textContent).toBe("1 marca, 1 sem rótulo.");
    fireEvent.change(screen.getByLabelText("Rótulo da marca 1"), { target: { value: "núcleo" } }); expect(screen.getByRole("status").textContent).toBe("1 marca.");
    fireEvent.change(screen.getByLabelText("Tipo de marca"), { target: { value: "seta" } });
    const quadro = container.querySelector("[data-quadro]") as HTMLElement; quadro.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 200, right: 400, bottom: 200, x: 0, y: 0, toJSON: () => ({}) });
    fireEvent.click(quadro, { clientX: 40, clientY: 20 }); expect(screen.getByRole("status").textContent).toBe("Agora toque onde a seta termina.");
    fireEvent.click(quadro, { clientX: 200, clientY: 100 });
    expect([...container.querySelectorAll("[data-legenda] li")].map((l) => l.textContent)).toEqual(["1.pontoTirar", "2.setaTirar"]);
    expect(decodeURIComponent((container.querySelector("[data-marcas]") as HTMLImageElement).src)).toContain('<line x1="80" y1="40" x2="400" y2="200" stroke="#e11d48"');
    fireEvent.click(screen.getByRole("button", { name: "Tirar a marca 1" }));
    expect([...container.querySelectorAll("[data-legenda] li")].map((l) => l.textContent)).toEqual(["1.setaTirar"]);
  });
  it("recusa o que não é imagem de pontos", async () => {
    prepararLeitura("data:image/svg+xml;base64,AAAA");
    const { container } = render(<MarcarImagem />);
    fireEvent.change(screen.getByLabelText("Imagem"), { target: { files: [new File(["x"], "a.svg", { type: "image/svg+xml" })] } });
    await waitFor(() => expect(container.querySelector("[aria-live]")!.textContent).toBe("Só abro PNG, JPEG, WebP ou GIF.")); expect(container.querySelector("[data-quadro]")).toBeNull();
  });
});
