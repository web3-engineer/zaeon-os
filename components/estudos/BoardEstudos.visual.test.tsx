// @vitest-environment jsdom
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ mudar: vi.fn(), cards: [] as any[], papel: "dono" }));
vi.mock("next-auth/react", () => ({ useSession: () => ({ data: { user: { id: "user" } } }) }));
vi.mock("./BlueprintEstudo", () => ({ default: () => null }));
vi.mock("./ConvitesBoard", () => ({ default: () => <button>Pessoas</button> }));
vi.mock("./useBoardEstudos", () => ({ useBoardEstudos: () => ({ board: { id: "board", titulo: "Meus estudos", cards: mocks.cards, papel: mocks.papel, rev: 0 }, compartilhados: [], presentes: [], cursores: {}, gerando: {}, mudar: mocks.mudar, moverCursor: vi.fn(), abrir: vi.fn(), convidar: vi.fn() }) }));
import BoardEstudos, { DESFAZER_MS } from "./BoardEstudos";
afterEach(() => { cleanup(); mocks.mudar.mockClear(); mocks.cards = []; mocks.papel = "dono"; vi.unstubAllGlobals(); });

/** #919 item 2: "+ Criar" abre a lista (Estudo, Nota, Pergunta) */
const criarNoBoard = (nome: string) => { fireEvent.click(screen.getByRole("button", { name: "Criar" })); fireEvent.click(screen.getByRole("menuitem", { name: new RegExp(`^${nome}`) })); };

describe("quadro de estudos", () => {
  it("permite criar uma nota pela barra do quadro", () => {
    render(<BoardEstudos />);
    criarNoBoard("Nota");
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
    // #919 item 5: o board abre a 80% (era 55%), então 55 px de arrasto = 55 / 0,8 ≈ 69 no board
    expect(mocks.mudar).toHaveBeenCalledWith([expect.objectContaining({ id: "nota-1", x: 169, y: 269 })]);
  });
  it("mantém os cards somente para leitura quando a pessoa é leitora", () => {
    mocks.papel = "leitor";
    mocks.cards = [{ id: "nota-1", tipo: "nota", x: 100, y: 200, w: 260, titulo: "Nota", corpo: "Conteúdo" }];
    render(<BoardEstudos />);
    expect(screen.queryByRole("button", { name: "Editar card" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Apagar card" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Criar" })).toBeNull();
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
  it("apagar tira o card da tela na hora, mas só apaga no servidor quando o Desfazer some (#896)", () => {
    vi.useFakeTimers();
    try {
      mocks.cards = [{ id: "nota-1", tipo: "nota", x: 100, y: 200, w: 260, titulo: "Minha nota", corpo: "Texto" }];
      render(<BoardEstudos />);
      fireEvent.click(screen.getByRole("button", { name: "Apagar card" }));
      expect(screen.queryByText("Texto")).toBeNull();
      expect(screen.getByText("Card “Minha nota” apagado")).toBeTruthy();
      expect(mocks.mudar).not.toHaveBeenCalled();
      act(() => { vi.advanceTimersByTime(DESFAZER_MS); });
      expect(mocks.mudar).toHaveBeenCalledWith([], ["nota-1"]);
      expect(screen.queryByText("Card “Minha nota” apagado")).toBeNull();
    } finally { vi.useRealTimers(); }
  });
  it("Desfazer devolve o card sem apagar nada no servidor, com os filhos e os selos intactos (#896)", () => {
    vi.useFakeTimers();
    try {
      mocks.cards = [
        { id: "estudo-1", tipo: "estudo", x: 600, y: 100, w: 360, titulo: "MBA", selos: [{ tipo: "x" }] },
        { id: "nota-1", tipo: "nota", x: 100, y: 100, w: 260, pai: "estudo-1", corpo: "Filho" },
      ];
      render(<BoardEstudos />);
      fireEvent.click(screen.getAllByRole("button", { name: "Apagar card" })[0]!);
      expect(screen.queryByText("MBA")).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Desfazer" }));
      expect(screen.getByText("MBA")).toBeTruthy();
      expect(screen.getByText("Filho")).toBeTruthy();
      act(() => { vi.advanceTimersByTime(DESFAZER_MS * 2); });
      expect(mocks.mudar).not.toHaveBeenCalled();
    } finally { vi.useRealTimers(); }
  });
  it("apagar um segundo card confirma o primeiro na hora (#896)", () => {
    vi.useFakeTimers();
    try {
      mocks.cards = [
        { id: "nota-1", tipo: "nota", x: 100, y: 100, w: 260, corpo: "Um" },
        { id: "nota-2", tipo: "nota", x: 100, y: 400, w: 260, corpo: "Dois" },
      ];
      render(<BoardEstudos />);
      fireEvent.click(screen.getAllByRole("button", { name: "Apagar card" })[0]!);
      fireEvent.click(screen.getAllByRole("button", { name: "Apagar card" })[0]!);
      expect(mocks.mudar).toHaveBeenCalledTimes(1);
      // o card que sobra (antigo, sem num) ganha o número que já mostrava (#901, revisão do #903)
      expect(mocks.mudar).toHaveBeenCalledWith([expect.objectContaining({ id: "nota-2", num: 2 })], ["nota-1"]);
    } finally { vi.useRealTimers(); }
  });
  it("sair da tela com um card esperando o Desfazer apaga de vez (#896)", () => {
    vi.useFakeTimers();
    try {
      mocks.cards = [{ id: "nota-1", tipo: "nota", x: 100, y: 200, w: 260, corpo: "Texto" }];
      const { unmount } = render(<BoardEstudos />);
      fireEvent.click(screen.getByRole("button", { name: "Apagar card" }));
      unmount();
      expect(mocks.mudar).toHaveBeenCalledWith([], ["nota-1"]);
    } finally { vi.useRealTimers(); }
  });
  it("estudo vazio mostra os passos do guia em vez de zeros, e um único botão principal (#896, #919 item 7)", () => {
    mocks.cards = [{ id: "estudo-1", tipo: "estudo", x: 100, y: 100, w: 360, titulo: "MBA" }];
    const { container } = render(<BoardEstudos />);
    expect(screen.queryByText("PROFUNDIDADE")).toBeNull();
    expect(screen.queryByText(/0 confirmações/)).toBeNull();
    expect([...container.querySelectorAll("[data-passo]")].map((p) => [p.getAttribute("data-passo"), p.hasAttribute("data-feito")])).toEqual([["tema", true], ["percurso", false], ["resposta", false]]);
    const principais = container.querySelectorAll("[data-principal]");
    expect(principais).toHaveLength(1);
    expect(principais[0]!.textContent).toContain("Gerar percurso");
  });
  it("estudo com passos mostra a profundidade e só os contadores que existem (#896)", () => {
    mocks.cards = [
      { id: "estudo-1", tipo: "estudo", x: 600, y: 100, w: 360, titulo: "MBA" },
      { id: "percurso-1", tipo: "percurso", x: 100, y: 100, w: 300, pai: "estudo-1", titulo: "Passo" },
    ];
    render(<BoardEstudos />);
    expect(screen.getByText("PROFUNDIDADE")).toBeTruthy();
    expect(screen.getByText("1 passo")).toBeTruthy();
  });
  it("oferece controles de zoom identificados", () => {
    render(<BoardEstudos />);
    expect(screen.getByRole("button", { name: "Aumentar zoom" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Diminuir zoom" })).toBeTruthy();
  });
});
