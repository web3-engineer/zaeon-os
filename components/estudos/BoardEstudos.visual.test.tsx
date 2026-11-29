// @vitest-environment jsdom
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ mudar: vi.fn(), cards: [] as any[], papel: "dono" }));
vi.mock("next-auth/react", () => ({ useSession: () => ({ data: { user: { id: "user" } } }) }));
vi.mock("./BlueprintEstudo", () => ({ default: () => null }));
vi.mock("./ConvitesBoard", () => ({ default: () => <button>Pessoas</button> }));
vi.mock("./useBoardEstudos", () => ({ useBoardEstudos: () => ({ board: { id: "board", titulo: "Meus estudos", cards: mocks.cards, papel: mocks.papel, rev: 0 }, compartilhados: [], presentes: [], cursores: {}, gerando: {}, mudar: mocks.mudar, moverCursor: vi.fn(), abrir: vi.fn(), convidar: vi.fn() }) }));
import BoardEstudos from "./BoardEstudos";
afterEach(() => { cleanup(); mocks.mudar.mockClear(); mocks.cards = []; mocks.papel = "dono"; vi.unstubAllGlobals(); });

describe("quadro de estudos", () => {
  it("permite criar uma nota pela barra do quadro", () => {
    render(<BoardEstudos />);
    fireEvent.click(screen.getByRole("button", { name: "Adicionar nota" }));
    expect(mocks.mudar).toHaveBeenCalledWith([expect.objectContaining({ tipo: "nota" })]);
  });
  it("salva a nova posição ao soltar um card arrastado", () => {
    vi.stubGlobal("PointerEvent", MouseEvent);
    mocks.cards = [{ id: "nota-1", tipo: "nota", x: 100, y: 200, w: 260, corpo: "Minha nota" }];
    const { container } = render(<BoardEstudos />);
    const cabecalho = screen.getByText("Minha nota");
    const quadro = container.firstElementChild!;
    fireEvent.pointerDown(cabecalho, { button: 0, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(quadro, { clientX: 155, clientY: 155 });
    fireEvent.pointerUp(quadro, { clientX: 155, clientY: 155 });
    expect(mocks.mudar).toHaveBeenCalledWith([expect.objectContaining({ id: "nota-1", x: 200, y: 300 })]);
  });
  it("mantém os cards somente para leitura quando a pessoa é leitora", () => {
    mocks.papel = "leitor";
    mocks.cards = [{ id: "nota-1", tipo: "nota", x: 100, y: 200, w: 260, titulo: "Nota", corpo: "Conteúdo" }];
    render(<BoardEstudos />);
    expect(screen.queryByRole("button", { name: "Editar card" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Apagar" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Adicionar nota" })).toBeNull();
    fireEvent.doubleClick(screen.getByText("Conteúdo"));
    expect(screen.queryByPlaceholderText("título")).toBeNull();
    expect(mocks.mudar).not.toHaveBeenCalled();
  });
  it("permite editar o card com um botão e salva o texto ao sair do editor", () => {
    mocks.cards = [{ id: "nota-1", tipo: "nota", x: 100, y: 200, w: 260, titulo: "Nota", corpo: "Antes" }];
    render(<BoardEstudos />);
    fireEvent.click(screen.getByRole("button", { name: "Editar card" }));
    const texto = screen.getByPlaceholderText("o que você sabe / quer descobrir…");
    fireEvent.change(texto, { target: { value: "Depois" } });
    fireEvent.blur(texto, { relatedTarget: null });
    expect(mocks.mudar).toHaveBeenCalledWith([expect.objectContaining({ id: "nota-1", corpo: "Depois" })]);
  });
  it("mantém o centro do quadro no mesmo lugar ao usar o zoom", () => {
    const medir = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, width: 800, height: 600, right: 800, bottom: 600, x: 0, y: 0, toJSON: () => ({}) });
    mocks.cards = [{ id: "nota-1", tipo: "nota", x: 100, y: 200, w: 260, corpo: "Minha nota" }];
    const { container } = render(<BoardEstudos />);
    const mundo = container.querySelector(".origin-top-left") as HTMLElement;
    const centroDoMundo = () => {
      const m = mundo.style.transform.match(/translate\(([-.\d]+)px, ([-.\d]+)px\) scale\(([-.\d]+)\)/)!;
      return { x: (400 - Number(m[1])) / Number(m[3]), y: (300 - Number(m[2])) / Number(m[3]) };
    };
    const antes = centroDoMundo();
    fireEvent.click(screen.getByRole("button", { name: "Aumentar zoom" }));
    expect(centroDoMundo().x).toBeCloseTo(antes.x);
    expect(centroDoMundo().y).toBeCloseTo(antes.y);
    medir.mockRestore();
  });
  it("oferece controles de zoom identificados", () => {
    render(<BoardEstudos />);
    expect(screen.getByRole("button", { name: "Aumentar zoom" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Diminuir zoom" })).toBeTruthy();
  });
});
