// @vitest-environment jsdom
/**
 * #919: board compartilhado mais simples — a barra com 3 botões (+ Criar e Compartilhar, sem o "Zaeon"), os botões do
 * card só quando ele está selecionado, abrir legível, a área que não rola ao editar, duplo clique no fundo, o guia do
 * primeiro board, o board vazio e o "Voltar ao blueprint".
 */
import React from "react";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ mudar: vi.fn(), gerar: vi.fn(), cards: [] as any[], papel: "dono" }));
vi.mock("next-auth/react", () => ({ useSession: () => ({ data: { user: { id: "user" } } }) }));
vi.mock("./BlueprintEstudo", () => ({ default: () => null }));
vi.mock("./ConvitesBoard", () => ({ default: () => <button>Compartilhar</button> }));
vi.mock("./useBoardEstudos", () => ({ useBoardEstudos: () => ({ board: { id: "board", titulo: "Meus estudos", cards: mocks.cards, papel: mocks.papel, rev: 0 }, compartilhados: [], presentes: [], cursores: {}, gerando: {}, mudar: mocks.mudar, gerar: mocks.gerar, moverCursor: vi.fn(), abrir: vi.fn(), convidar: vi.fn() }) }));
import BoardEstudos, { OPCOES_CRIAR, ZOOM_MIN_AO_ABRIR, camAoAbrir, deslocarParaVer } from "./BoardEstudos";
import { boardInicial, passosDoGuia } from "@/lib/estudos/board";

afterEach(() => { cleanup(); mocks.mudar.mockClear(); mocks.gerar.mockReset(); mocks.cards = []; mocks.papel = "dono"; vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const estudo = { id: "e1", tipo: "estudo", x: 600, y: 100, w: 380, titulo: "Fotossíntese", num: 1 };

describe("#919 grupo 1: a barra de cima", () => {
  it("3 botões: seletor, + Criar e Compartilhar — sem Zaeon, Estudo/Nota/Pergunta soltos, Pessoas ou Link", () => {
    mocks.cards = [estudo];
    const { container } = render(<BoardEstudos />);
    expect(screen.getByRole("button", { name: "Criar" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Compartilhar" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Board aberto:/ })).toBeTruthy(); // o seletor de boards
    for (const velho of ["Adicionar estudo", "Adicionar nota", "Adicionar pergunta", "Link"]) expect(screen.queryByRole("button", { name: velho })).toBeNull();
    expect([...container.querySelectorAll("span")].some((s) => s.textContent === "Zaeon")).toBe(false);
  });

  it("+ Criar abre Estudo, Nota e Pergunta, cada um com a linha do que é; escolher cria e fecha", () => {
    render(<BoardEstudos />);
    fireEvent.click(screen.getByRole("button", { name: "Criar" }));
    const itens = screen.getAllByRole("menuitem");
    expect(itens.map((i) => i.textContent)).toEqual(OPCOES_CRIAR.map((o) => o.nome + o.linha));
    fireEvent.click(screen.getByRole("menuitem", { name: /^Pergunta/ }));
    expect(mocks.mudar).toHaveBeenCalledWith([expect.objectContaining({ tipo: "pergunta" })]);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("+ Criar fecha com Esc; quem só vê não tem o + Criar", () => {
    const { unmount } = render(<BoardEstudos />);
    fireEvent.click(screen.getByRole("button", { name: "Criar" }));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    unmount();
    mocks.papel = "leitor";
    render(<BoardEstudos />);
    expect(screen.queryByRole("button", { name: "Criar" })).toBeNull();
  });
});

describe("#919 item 4: botões do card só quando ele está selecionado", () => {
  it("o estudo mostra só o Gerar percurso; selecionado, aparece o ⋯ Mais com o resto", () => {
    mocks.cards = [estudo];
    const { container } = render(<BoardEstudos />);
    const card = container.querySelector("[data-card=\"e1\"]")!;
    expect([...card.querySelectorAll("button")].map((b) => b.textContent).filter((t) => /percurso|certeira|Blueprint|Especulação|Nota|Mais/.test(t ?? ""))).toEqual(["⟵ Gerar percurso"]);
    fireEvent.pointerDown(card, { button: 0 });
    fireEvent.click(screen.getByRole("button", { name: "⋯ Mais" }));
    for (const n of [/Resposta certeira/, /Blueprint/, /\+ Especulação/, /\+ Nota/]) expect(screen.getByRole("button", { name: n })).toBeTruthy();
    expect(container.querySelectorAll("[data-principal]")).toHaveLength(1);
  });

  it("clicar no fundo tira a seleção (e o ⋯ Mais some)", () => {
    vi.stubGlobal("PointerEvent", MouseEvent); // o jsdom não tem PointerEvent: sem isso o `button` não chega
    mocks.cards = [estudo];
    const { container } = render(<BoardEstudos />);
    fireEvent.pointerDown(container.querySelector("[data-card=\"e1\"]")!, { button: 0 });
    expect(screen.getByRole("button", { name: "⋯ Mais" })).toBeTruthy();
    fireEvent.pointerDown(container.firstElementChild!, { button: 0 });
    expect(screen.queryByRole("button", { name: "⋯ Mais" })).toBeNull();
  });

  it("o ⋯ Mais não reabre sozinho quando a seleção vai para outro card e volta (revisão do #920)", () => {
    vi.stubGlobal("PointerEvent", MouseEvent);
    mocks.cards = [estudo, { ...estudo, id: "e2", x: 1200, titulo: "Mitose", num: 2 }];
    const { container } = render(<BoardEstudos />);
    const e1 = container.querySelector("[data-card=\"e1\"]")!, e2 = container.querySelector("[data-card=\"e2\"]")!;
    fireEvent.pointerDown(e1, { button: 0 });
    fireEvent.click(screen.getByRole("button", { name: "⋯ Mais" }));
    expect(screen.getByRole("button", { name: "⋯ Mais" }).getAttribute("aria-expanded")).toBe("true");
    fireEvent.pointerDown(e2, { button: 0 });
    fireEvent.pointerDown(e1, { button: 0 });
    expect(screen.getByRole("button", { name: "⋯ Mais" }).getAttribute("aria-expanded")).toBe("false");
  });

  it("pelo teclado: focar o card também seleciona", () => {
    mocks.cards = [estudo];
    const { container } = render(<BoardEstudos />);
    fireEvent.focus(container.querySelector("[data-card=\"e1\"]")!);
    expect(screen.getByRole("button", { name: "⋯ Mais" }).getAttribute("aria-expanded")).toBe("false");
  });
});

describe("#919 item 5: abrir com letra legível", () => {
  const muitos = Array.from({ length: 6 }, (_, i) => ({ id: `n${i}`, tipo: "nota", x: i * 600, y: 100, w: 260 }));
  it("no computador, com muitos cards, abre a 80% no card principal (antes ia a 35%)", () => {
    const cam = camAoAbrir([{ ...estudo, x: 1500 }, ...muitos] as any, 1280);
    expect(cam.z).toBe(ZOOM_MIN_AO_ABRIR);
    expect(cam.x).toBeCloseTo(640 - (1500 + 190) * 0.8);
  });
  it("no computador, se tudo cabe a 80% ou mais, mostra tudo", () => {
    const cam = camAoAbrir([estudo] as any, 1280);
    expect(cam.z).toBe(1);
  });
  it("o board aberto usa esse zoom de verdade (o número da barra de zoom)", () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ width: 1280, height: 800, left: 0, top: 0, right: 1280, bottom: 800, x: 0, y: 0, toJSON() {} } as DOMRect);
    mocks.cards = [{ ...estudo, x: 1500 }, ...muitos] as any;
    render(<BoardEstudos />);
    expect(screen.getByText("80%")).toBeTruthy();
  });
  it("no celular, entre 80% e 85% (antes podia abrir a 55%)", () => {
    expect(camAoAbrir([estudo] as any, 320).z).toBe(0.8);
    expect(camAoAbrir([estudo] as any, 700).z).toBe(0.85);
  });
});

describe("#919 item 5b: a barra do board não some ao editar um card", () => {
  it("se o navegador rolar a área do board, ela volta ao lugar na hora", () => {
    mocks.cards = [estudo];
    const { container } = render(<BoardEstudos />);
    const area = container.firstElementChild as HTMLElement;
    area.scrollTop = 243;
    fireEvent.scroll(area);
    expect(area.scrollTop).toBe(0);
  });
  it("o editor foca sem rolar (preventScroll), no lugar do autoFocus", () => {
    const foco = vi.spyOn(HTMLElement.prototype, "focus");
    mocks.cards = [estudo];
    render(<BoardEstudos />);
    fireEvent.click(screen.getByRole("button", { name: "Editar card" }));
    expect(foco).toHaveBeenCalledWith({ preventScroll: true });
  });
  it("deslocarParaVer: a câmera traz o card para entre a barra e o zoom", () => {
    const area = { top: 0, bottom: 600 };
    expect(deslocarParaVer({ top: 200, bottom: 400 }, area, 60)).toBe(0);
    expect(deslocarParaVer({ top: 450, bottom: 650 }, area, 60)).toBe(524 - 650);
    expect(deslocarParaVer({ top: 10, bottom: 200 }, area, 60)).toBe(72 - 10);
    expect(deslocarParaVer({ top: 100, bottom: 900 }, area, 60)).toBe(72 - 100); // maior que o espaço: o começo
  });
});

describe("#919 item 6: duplo clique no fundo cria uma nota", () => {
  it("a nota criada abre já em edição", () => {
    mocks.cards = [estudo];
    mocks.mudar.mockImplementation((cs: any[]) => { mocks.cards = [...mocks.cards, ...cs]; });
    const { container, rerender } = render(<BoardEstudos />);
    expect(screen.queryByPlaceholderText("título")).toBeNull();
    fireEvent.doubleClick(container.firstElementChild!, { clientX: 300, clientY: 300 });
    rerender(<BoardEstudos />);
    expect(screen.getByPlaceholderText("título")).toBeTruthy();
    mocks.mudar.mockImplementation(() => {});
  });
  it("no fundo: cria uma Nota ali, já em edição", () => {
    mocks.cards = [estudo];
    const { container } = render(<BoardEstudos />);
    fireEvent.doubleClick(container.firstElementChild!, { clientX: 300, clientY: 300 });
    fireEvent.doubleClick(container.firstElementChild!, { clientX: 500, clientY: 380 });
    const [a, b] = mocks.mudar.mock.calls.map(([cs]) => cs[0]);
    expect(a.tipo).toBe("nota");
    // no ponto do clique: 200 px e 80 px de tela viram 200/zoom e 80/zoom no board (zoom de 80% ao abrir no jsdom)
    expect(b.x - a.x).toBeCloseTo(200 / 0.8, 0);
    expect(b.y - a.y).toBeCloseTo(80 / 0.8, 0);
  });
  it("num card não cria (lá o duplo clique edita); quem só vê não cria", () => {
    mocks.cards = [estudo];
    const { container, unmount } = render(<BoardEstudos />);
    fireEvent.doubleClick(screen.getByText("Fotossíntese"));
    expect(mocks.mudar).not.toHaveBeenCalled();
    unmount();
    mocks.papel = "leitor";
    const r = render(<BoardEstudos />);
    fireEvent.doubleClick(r.container.firstElementChild!);
    expect(mocks.mudar).not.toHaveBeenCalled();
    void container;
  });
});

describe("#919 grupo 3: primeiro uso", () => {
  it("o board novo tem UM card de estudo (antes, 2 de texto longo)", () => {
    const cs = boardInicial("u");
    expect(cs).toHaveLength(1);
    expect(cs[0]).toMatchObject({ tipo: "estudo", titulo: "Qual é o seu estudo?" });
    expect(cs[0]!.corpo).toBeUndefined();
  });

  it("passosDoGuia: tema, percurso e resposta ganham ✓ conforme a pessoa faz", () => {
    const e = { id: "e", tipo: "estudo", x: 0, y: 0, w: 380, titulo: "Qual é o seu estudo?" } as any;
    expect(passosDoGuia([e], "e")).toEqual({ tema: false, percurso: false, resposta: false, feitos: false });
    const comTema = { ...e, titulo: "Fotossíntese" };
    const passo = { id: "p", tipo: "percurso", x: 0, y: 0, w: 300, pai: "e" } as any;
    expect(passosDoGuia([comTema, passo], "e")).toMatchObject({ tema: true, percurso: true, resposta: false });
    // especulação feita à mão não conta como resposta certeira; a confirmação (dentro do passo) conta
    const aMao = { id: "s", tipo: "especulacao", x: 0, y: 0, w: 240, pai: "e", titulo: "minha ideia" } as any;
    expect(passosDoGuia([comTema, passo, aMao], "e").resposta).toBe(false);
    const conf = { id: "c", tipo: "confirmacao", x: 0, y: 0, w: 300, pai: "p" } as any;
    expect(passosDoGuia([comTema, passo, conf], "e")).toEqual({ tema: true, percurso: true, resposta: true, feitos: true });
  });

  it("o card mostra os 3 passos com ✓; com os três feitos, o guia some", () => {
    mocks.cards = [{ ...estudo, titulo: "Qual é o seu estudo?" }];
    const { container, unmount } = render(<BoardEstudos />);
    expect([...container.querySelectorAll("[data-passo]")].map((p) => p.textContent)).toEqual(["1Escreva o tema", "2Gerar percurso", "3Resposta certeira"]);
    unmount();
    mocks.cards = [estudo, { id: "p", tipo: "percurso", x: 0, y: 0, w: 300, pai: "e1" }, { id: "c", tipo: "confirmacao", x: 0, y: 0, w: 300, pai: "p", fontes: [{ titulo: "A" }] }];
    const r = render(<BoardEstudos />);
    expect(r.container.querySelector("[data-guia]")).toBeNull();
    expect(screen.getByText("PROFUNDIDADE")).toBeTruthy();
  });

  it("board vazio: boas-vindas com Estudo e Pergunta; quem só vê lê que está vazio", () => {
    const { container, unmount } = render(<BoardEstudos />);
    const vazio = container.querySelector("[data-board-vazio]")!;
    expect(vazio.textContent).toContain("Comece criando um Estudo ou uma Pergunta");
    fireEvent.click(screen.getByRole("button", { name: "Estudo" }));
    expect(mocks.mudar).toHaveBeenCalledWith([expect.objectContaining({ tipo: "estudo" })]);
    unmount();
    mocks.papel = "leitor";
    const r = render(<BoardEstudos />);
    expect(r.container.querySelector("[data-board-vazio]")!.textContent).toBe("Este board ainda está vazio.");
  });

  it("com cards, não há boas-vindas", () => {
    mocks.cards = [estudo];
    const { container } = render(<BoardEstudos />);
    expect(container.querySelector("[data-board-vazio]")).toBeNull();
  });

  it("item 10: o botão do rodapé diz “Voltar ao blueprint”", () => {
    const fonte = readFileSync("app/workstation/student/StudyRoomContent.tsx", "utf8");
    expect(fonte).toContain("← Voltar ao blueprint");
    expect(fonte).not.toContain(">← blueprints<");
  });
});
