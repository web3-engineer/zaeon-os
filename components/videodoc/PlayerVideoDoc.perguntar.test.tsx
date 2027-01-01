// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

vi.mock("next/dynamic", () => ({ default: () => () => null }));   // o holograma 3D não entra no teste
const roteiro = { titulo: "Fotossíntese", slides: [{ titulo: "A ideia central", topicos: [{ id: "t1", texto: "Luz vira açúcar" }], frases: [{ fala: "A planta usa luz.", legenda: "A planta usa luz.", alvo: "t1" }, { fala: "E guarda energia.", legenda: "E guarda energia.", alvo: "t1" }] }] };
vi.mock("./useVideoDoc", () => ({ MOTIVO_ERRO: {}, duracaoTexto: () => "0:10", useVideoDoc: () => ({ video: { status: "done", duracao: 10, roteiro, tempos: [0, 5, 10], audioUrl: "" }, falhou: false }) }));
import PlayerVideoDoc from "./PlayerVideoDoc";

afterEach(cleanup);
describe("“Perguntar” no vídeo do documento", () => {
  it("com o chat por perto: o botão pausa, entrega o começo da pergunta sobre o ponto na tela e fecha o vídeo", () => {
    const aoPerguntar = vi.fn(), onFechar = vi.fn();
    const pausa = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
    render(<PlayerVideoDoc videoId="v1" titulo="Fotossíntese" tela aoPerguntar={aoPerguntar} onFechar={onFechar} />);
    fireEvent.click(screen.getByRole("button", { name: "Perguntar" }));
    expect(aoPerguntar).toHaveBeenCalledTimes(1);
    expect(aoPerguntar.mock.calls[0]![0]).toMatch(/^No vídeo “Fotossíntese”, no slide “A ideia central”(, sobre o ponto “Luz vira açúcar”)?: $/);
    expect(pausa).toHaveBeenCalled(); expect(onFechar).toHaveBeenCalledTimes(1);
    pausa.mockRestore();
  });
  it("sem chat por perto (no leitor de obras, na prancha), o botão não aparece", () => {
    render(<PlayerVideoDoc videoId="v1" onFechar={() => {}} />);
    expect(screen.queryByRole("button", { name: "Perguntar" })).toBeNull(); expect(screen.getByRole("button", { name: /Ponteiro/ })).toBeTruthy();
  });
});
