// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
vi.mock("@/components/study/ChatMarkdown", () => ({ default: ({ text }: { text: string }) => <div data-testid="md">{text}</div> }));
import Visor from "./Visor";

afterEach(cleanup);
const arq = (conteudo: string) => ({ id: "a1", noId: "l1", nome: "Vídeo — Crânio.md", tipo: "texto" as const, conteudo, origem: "ia" as const, criadoEm: 1 });

describe("Visor — o vídeo da lição", () => {
  it("o arquivo de vídeo mostra a capa e só carrega o player depois do clique", () => {
    const { container } = render(<Visor a={arq("[Aula do crânio — Canal](https://www.youtube.com/watch?v=abcdefghijk)\n")} arvore={[]} />);
    expect(container.querySelector("iframe")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Assistir: Aula do crânio — Canal" }));
    expect(container.querySelector("iframe")?.getAttribute("src")).toBe("https://www.youtube-nocookie.com/embed/abcdefghijk?autoplay=1&rel=0");
    expect(screen.getByRole("link", { name: "abrir no YouTube" }).getAttribute("href")).toBe("https://www.youtube.com/watch?v=abcdefghijk");
  });
  it("texto comum com um link no meio continua sendo texto", () => {
    const { container } = render(<Visor a={arq("# Lição\n\nVeja [isto](https://www.youtube.com/watch?v=abcdefghijk).")} arvore={[]} />);
    expect(container.querySelector("iframe")).toBeNull();
    expect(screen.getByTestId("md")).toBeTruthy();
  });
});
