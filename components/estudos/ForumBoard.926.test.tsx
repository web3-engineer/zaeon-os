// @vitest-environment jsdom
/**
 * #926 PR 2: fórum e board sem o que atrapalha — o "← Blueprint" na barra de cima, o feed no meio, sem os códigos,
 * card vazio fora do feed, o + e o "⋯ Mais" que fecham com Esc e clicando fora, um botão âmbar só, o "Ver tudo" que
 * não desce de 40% e a conversa recolhida no botão "Conversa".
 */
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";

const m = vi.hoisted(() => ({ cards: [] as any[], papel: "dono", forum: true, mudar: vi.fn(), boardFixo: null as any }));
vi.mock("next-auth/react", () => ({ useSession: () => ({ data: { user: { id: "eu", name: "Don" } } }) }));
vi.mock("./BlueprintEstudo", () => ({ default: () => null }));
vi.mock("./ConvitesBoard", () => ({ default: () => <button className="board-tool">Compartilhar</button> }));
vi.mock("./useFalaNoBoard", () => ({ useFalaNoBoard: () => ({ aoVivo: false, falas: [], baloes: {}, voz: { naVoz: [], mic: [] }, euNaVoz: false, meuMic: false, audios: {}, falar: vi.fn(), entrarAudio: vi.fn(), sairAudio: vi.fn(), alternarMic: vi.fn(), recarregarHistorico: vi.fn() }) }));
vi.mock("./useBoardEstudos", () => ({
  useBoardEstudos: () => ({
    // #936: boardFixo = o MESMO objeto a cada render, como no app (um objeto novo a cada render rodava os efeitos de novo)
    board: m.boardFixo ?? { id: "b1", titulo: "Meus estudos", cards: m.cards, papel: m.papel, rev: 1, donoId: "eu" }, forum: m.forum,
    compartilhados: [], presentes: [], cursores: {}, gerando: {}, progresso: {}, mudar: m.mudar, gerar: vi.fn(), conversar: vi.fn(),
    moverCursor: vi.fn(), abrir: vi.fn(), convidar: vi.fn(), ouvir: () => () => {}, receber: vi.fn(), tentarSalvar: vi.fn(),
  }),
}));
import BoardEstudos, { ZOOM_MIN_VER_TUDO, temaAtivo } from "./BoardEstudos";
import { cardVazio } from "@/lib/estudos/forum";

const estudo = (id: string, extra: any = {}) => ({ id, tipo: "estudo", x: 600, y: 100, w: 380, titulo: `Estudo ${id}`, num: 1, ...extra });
const passo = (id: string, pai: string, extra: any = {}) => ({ id, tipo: "percurso", x: 100, y: 100, w: 300, pai, titulo: `Passo ${id}`, ...extra });

beforeEach(() => {
  m.papel = "dono"; m.forum = true; localStorage.clear();
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ contagem: {} }))));
});
afterEach(() => { cleanup(); m.mudar.mockClear(); m.cards = []; m.boardFixo = null; vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("#926 PR 2 · fórum", () => {
  it("o '← Blueprint' fica na barra de cima e volta ao blueprint", () => {
    m.cards = [estudo("e1")];
    const voltar = vi.fn();
    const { container } = render(<BoardEstudos onVoltar={voltar} />);
    const barra = container.querySelector("[data-forum] > div")!;
    fireEvent.click(within(barra as HTMLElement).getByRole("button", { name: "Voltar ao blueprint" }));
    expect(voltar).toHaveBeenCalledTimes(1);
  });

  it("sem os códigos (E-01, P-02…) no carimbo; o tipo e o autor numa linha só", () => {
    m.cards = [estudo("e1", { autor: "eu" }), passo("p1", "e1", { num: 2 })];
    const { container } = render(<BoardEstudos />);
    expect(container.textContent).not.toMatch(/\b[EPSQNCV]-\d\d\b/);
    const carimbo = container.querySelector('[data-forum-card="e1"] > div')!;
    expect(carimbo.className).toContain("whitespace-nowrap");
    expect(carimbo.textContent).toContain("ESTUDO");
    expect(carimbo.textContent).toContain("por Você");
  });

  it("um card vazio e sem subcards não vira tema; vazio COM subcards continua (os filhos não somem)", () => {
    m.cards = [
      { id: "s1", tipo: "especulacao", x: 0, y: 0, w: 230, em: 9 },
      { id: "vazioComFilho", tipo: "nota", x: 0, y: 0, w: 260, em: 1 },
      { id: "filho", tipo: "nota", x: 0, y: 0, w: 260, pai: "vazioComFilho", titulo: "Filho", em: 2 },
      estudo("e1", { em: 5 }),
    ];
    const { container } = render(<BoardEstudos />);
    const temas = [...container.querySelectorAll("[data-tema]")].map((e) => e.getAttribute("data-tema"));
    expect(temas).not.toContain("s1");
    expect(temas).toEqual(expect.arrayContaining(["e1", "vazioComFilho"]));
    expect(screen.queryByText("Filho")).toBeTruthy();
  });

  it("o menu do + fecha com Esc e clicando fora", () => {
    m.cards = [estudo("e1")];
    const { container } = render(<BoardEstudos />);
    const card = container.querySelector('[data-forum-card="e1"]') as HTMLElement;
    fireEvent.click(within(card).getByRole("button", { name: "Acrescentar" }));
    expect(screen.getByRole("menu")).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    fireEvent.click(within(card).getByRole("button", { name: "Acrescentar" }));
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("o feed fica no meio (sem o recuo de 404 px) e a conversa vira o botão 'Conversa' em tela estreita", () => {
    m.cards = [estudo("e1")];
    const { container } = render(<BoardEstudos />);
    expect(container.innerHTML).not.toContain("pl-[404px]");
    expect(container.querySelector(".max-w-\\[640px\\]")).toBeTruthy();
    const botao = screen.getByRole("button", { name: /Abrir a conversa do board/ });
    expect(botao.className).toContain("min-[1360px]:hidden");
    const barra = screen.getByRole("region", { name: "Conversa do board" });
    expect(barra.className).toMatch(/(^| )hidden( |$)/);
    expect(barra.className).toContain("min-[1360px]:flex");
    fireEvent.click(botao);
    expect(screen.getByRole("region", { name: "Conversa do board" }).className).not.toMatch(/(^| )hidden( |$)/);
    // #947 PR 2: abrir já mostra as mensagens, e o × delas recolhe tudo
    fireEvent.click(screen.getByRole("button", { name: "Fechar a conversa" }));
    expect(screen.getByRole("button", { name: /Abrir a conversa do board/ })).toBeTruthy();
  });

  it("o 'Compartilhar' do fórum tem o formato dos outros botões (o CSS da barra entra no fórum)", () => {
    m.cards = [estudo("e1")];
    const { container } = render(<BoardEstudos />);
    expect([...container.querySelectorAll("style")].some((s) => s.textContent?.includes(".board-tool{"))).toBe(true);
  });
});

describe("#926 PR 2 · board", () => {
  beforeEach(() => { m.forum = false; });

  it("um botão âmbar só: o do estudo principal; os passos ficam com o contorno", () => {
    m.cards = [estudo("e1"), passo("p1", "e1"), passo("p2", "e1"), estudo("e2", { x: 1400 })];
    const { container } = render(<BoardEstudos />);
    const ambar = container.querySelectorAll("[data-principal]");
    expect(ambar).toHaveLength(1);
    expect(ambar[0]!.closest("[data-card]")!.getAttribute("data-card")).toBe("e1");
    expect(screen.getAllByRole("button", { name: /Resposta certeira/ })).toHaveLength(2);
  });

  it("o âmbar vai para o estudo do card selecionado", () => {
    m.cards = [estudo("e1"), estudo("e2", { x: 1400 }), passo("p9", "e2")];
    const { container } = render(<BoardEstudos />);
    fireEvent.pointerDown(container.querySelector('[data-card="p9"]')!, { button: 0 });
    const ambar = container.querySelectorAll("[data-principal]");
    expect(ambar).toHaveLength(1);
    expect(ambar[0]!.closest("[data-card]")!.getAttribute("data-card")).toBe("e2");
  });

  it("temaAtivo: a raiz do selecionado; sem seleção, o 1º estudo; sem estudo, a 1ª pergunta solta", () => {
    const cs = [estudo("e1"), passo("p1", "e1"), { id: "q1", tipo: "pergunta", x: 0, y: 0, w: 260 }] as any[];
    expect(temaAtivo(cs, null)).toBe("e1");
    expect(temaAtivo(cs, "p1")).toBe("e1");
    expect(temaAtivo(cs, "q1")).toBe("q1");
    expect(temaAtivo([cs[2]], null)).toBe("q1");
    expect(temaAtivo([], null)).toBeNull();
  });

  it("o '⋯ Mais' abre por cima (não cresce o card) e fecha com Esc e clicando fora", () => {
    m.cards = [estudo("e1")];
    const { container } = render(<BoardEstudos />);
    fireEvent.pointerDown(container.querySelector('[data-card="e1"]')!, { button: 0 });
    fireEvent.click(screen.getByRole("button", { name: "⋯ Mais" }));
    const mais = container.querySelector("[data-mais]")!;
    expect(mais.className).toContain("absolute");
    expect(mais.className).not.toContain("w-full");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(container.querySelector("[data-mais]")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "⋯ Mais" }));
    expect(container.querySelector("[data-mais]")).toBeTruthy();
    fireEvent.pointerDown(document.body);
    expect(container.querySelector("[data-mais]")).toBeNull();
  });

  it("'Ver tudo' não desce de 40% num board grande e mostra o começo dele", () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, width: 1000, height: 700, right: 1000, bottom: 700, x: 0, y: 0, toJSON: () => ({}) });
    m.cards = Array.from({ length: 30 }, (_, i) => ({ id: `n${i}`, tipo: "nota", x: 0, y: i * 300, w: 260, titulo: `Nota ${i}`, num: i + 1 }));
    const { container } = render(<BoardEstudos />);
    fireEvent.click(screen.getByRole("button", { name: "Ver tudo" }));
    const mundo = container.querySelector(".origin-top-left") as HTMLElement;
    const [, , y, z] = mundo.style.transform.match(/translate\(([-.\d]+)px, ([-.\d]+)px\) scale\(([-.\d]+)\)/)!.map(Number);
    expect(z).toBe(ZOOM_MIN_VER_TUDO);
    expect(y).toBeGreaterThan(0); // o 1º card (y = 0) fica embaixo da barra de cima, à vista
    expect(screen.getByText("40%")).toBeTruthy();
  });

  it("o '← Blueprint' fica na barra de cima; no celular o 'Ver como fórum' vira 'Fórum'", () => {
    m.forum = true; localStorage.setItem("forum-visao:b1", "board");
    m.cards = [estudo("e1")];
    const voltar = vi.fn();
    render(<BoardEstudos onVoltar={voltar} />);
    fireEvent.click(screen.getByRole("button", { name: "Voltar ao blueprint" }));
    expect(voltar).toHaveBeenCalledTimes(1);
    const forum = screen.getByRole("button", { name: /Ver como fórum/ });
    expect(within(forum).getByText("Fórum").className).toContain("sm:hidden");
  });

  it("o zoom fica em pé no celular (flex-col) e deitado no computador (lg:flex-row); a conversa recolhe abaixo de lg", () => {
    m.cards = [estudo("e1")];
    render(<BoardEstudos />);
    const zoom = screen.getByRole("button", { name: "Ver tudo" }).parentElement!;
    expect(zoom.className).toContain("flex-col");
    expect(zoom.className).toContain("lg:flex-row");
    expect(screen.getByRole("button", { name: /Abrir a conversa do board/ }).className).toContain("lg:hidden");
  });
});

describe("#926 PR 2 · cardVazio", () => {
  it("vazio = sem título, texto, vídeo e fontes", () => {
    expect(cardVazio({ id: "a", tipo: "nota", x: 0, y: 0, w: 1 } as any)).toBe(true);
    expect(cardVazio({ id: "a", tipo: "nota", x: 0, y: 0, w: 1, corpo: "  " } as any)).toBe(true);
    expect(cardVazio({ id: "a", tipo: "nota", x: 0, y: 0, w: 1, titulo: "x" } as any)).toBe(false);
    expect(cardVazio({ id: "a", tipo: "video", x: 0, y: 0, w: 1, video: { id: "v", titulo: "t" } } as any)).toBe(false);
  });
});

describe("#936 · acabamento do fórum e do board", () => {
  it("abrindo no fórum e trocando para o board, a câmera enquadra os cards (não fica no padrão 85%)", () => {
    m.cards = [estudo("e1"), passo("p1", "e1")];
    m.boardFixo = { id: "b1", titulo: "Meus estudos", cards: m.cards, papel: "dono", rev: 1, donoId: "eu" };
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ x: 0, y: 0, left: 0, top: 0, right: 1200, bottom: 700, width: 1200, height: 700, toJSON: () => ({}) } as DOMRect);
    // A referência: o mesmo board aberto direto como board (já enquadra hoje).
    m.forum = false;
    const direto = render(<BoardEstudos />);
    const esperado = (direto.container.querySelector("[data-board-raiz] > div.origin-top-left") as HTMLElement).style.transform;
    direto.unmount();
    expect(esperado).not.toBe("translate(0px, 0px) scale(0.85)");
    m.forum = true;
    const { container } = render(<BoardEstudos />);
    expect(container.querySelector("[data-forum]")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Ver como board/ }));
    const mundo = container.querySelector("[data-board-raiz] > div.origin-top-left") as HTMLElement;
    expect(mundo).toBeTruthy();
    expect(mundo.style.transform).toBe(esperado);
  });

  it("no board, o carimbo mostra só o tipo — sem E-01/P-01", () => {
    m.forum = false;
    m.cards = [estudo("e1"), passo("p1", "e1", { num: 1 })];
    render(<BoardEstudos />);
    expect(screen.queryByText(/[ENCP]-\d\d/)).toBeNull();
  });

  it("no fórum, a 'Conversa' mora numa faixa própria no pé (não flutua por cima dos temas)", () => {
    m.cards = [estudo("e1")];
    const { container } = render(<BoardEstudos />);
    const botao = screen.getByRole("button", { name: /Abrir a conversa do board/ });
    const faixa = botao.parentElement!;
    expect(faixa.parentElement).toBe(container.querySelector("[data-forum]"));
    // A faixa reserva altura própria (h-16) e é a referência (relative) da Conversa, que é absolute dentro dela.
    expect(faixa.className.split(" ")).toEqual(expect.arrayContaining(["relative", "h-16", "shrink-0", "bg-white", "dark:bg-[#03182d]"]  /* #947 PR 2: claro e escuro */));
    expect(faixa.className).not.toMatch(/(^|s)(absolute|fixed)(s|$)/);
  });
});
