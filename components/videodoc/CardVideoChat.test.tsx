// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { EVT_PREENCHER_CHAT } from "@/lib/onboarding/tourSala";

// o player de verdade precisa de áudio e da rede; aqui entra um dublê que só mostra o que recebeu
vi.mock("next/dynamic", () => ({ default: () => (p: { titulo?: string; aoPerguntar?: (t: string) => void; onFechar: () => void }) => (
  <div data-player><span data-titulo>{p.titulo}</span><button type="button" onClick={() => { p.aoPerguntar?.("No vídeo “X”: "); p.onFechar(); }}>perguntar</button></div>
) }));
vi.mock("./useVideoDoc", () => ({ MOTIVO_ERRO: {}, duracaoTexto: () => "1 min", useVideoDoc: () => ({ video: { status: "done", duracao: 60 } }) }));
import CardVideoChat from "./CardVideoChat";

afterEach(cleanup);
describe("card do vídeo no chat", () => {
  it("o player aberto pelo chat recebe o nome do vídeo, e “Perguntar” leva o começo da pergunta para a caixa de mensagem e fecha o vídeo", () => {
    const ouvidos: unknown[] = []; const ouvir = (e: Event) => ouvidos.push((e as CustomEvent).detail);
    window.addEventListener(EVT_PREENCHER_CHAT, ouvir);
    render(<CardVideoChat videoId="v1" titulo="Fotossíntese" />);
    expect(document.querySelector("[data-player]")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Assistir o vídeo" }));
    expect(document.querySelector("[data-titulo]")!.textContent).toBe("Fotossíntese");
    fireEvent.click(screen.getByRole("button", { name: "perguntar" }));
    expect(ouvidos).toEqual([{ texto: "No vídeo “X”: " }]); expect(document.querySelector("[data-player]")).toBeNull();
    window.removeEventListener(EVT_PREENCHER_CHAT, ouvir);
  });
  it("sem vídeo, não mostra nada", () => { const { container } = render(<CardVideoChat titulo="x" />); expect(container.innerHTML).toBe(""); });
});
