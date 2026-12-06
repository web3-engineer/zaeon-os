// @vitest-environment jsdom
/** o FÓRUM de estudos: o feed (o mais novo em cima), os subcards, o "+", apagar com Desfazer, a troca de visão e o modal de vídeo */
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const m = vi.hoisted(() => ({ cards: [] as any[], papel: "dono", mudar: vi.fn(), conversar: vi.fn(async () => null as string | null), forum: true, chamadas: [] as { url: string; body?: any; method?: string }[] }));
vi.mock("next-auth/react", () => ({ useSession: () => ({ data: { user: { id: "eu", name: "Don" } } }) }));
vi.mock("./BlueprintEstudo", () => ({ default: () => null }));
vi.mock("./ConvitesBoard", () => ({ default: () => <button>Compartilhar</button> }));
vi.mock("./useFalaNoBoard", () => ({ useFalaNoBoard: () => ({ aoVivo: false, falas: [], baloes: {}, voz: { naVoz: [], mic: [] }, euNaVoz: false, meuMic: false, audios: {}, falar: vi.fn(), entrarAudio: vi.fn(), sairAudio: vi.fn(), alternarMic: vi.fn(), recarregarHistorico: vi.fn() }) }));
vi.mock("./useBoardEstudos", () => ({
  useBoardEstudos: () => ({
    board: { id: "b1", titulo: "Meus estudos", cards: m.cards, papel: m.papel, rev: 1, donoId: "eu" }, forum: m.forum,
    compartilhados: [], presentes: [], cursores: {}, gerando: {}, progresso: {}, mudar: m.mudar, gerar: vi.fn(), conversar: m.conversar,
    moverCursor: vi.fn(), abrir: vi.fn(), convidar: vi.fn(), ouvir: () => () => {}, receber: vi.fn(), tentarSalvar: vi.fn(),
  }),
}));
import BoardEstudos from "./BoardEstudos";

const card = (id: string, extra: any = {}) => ({ id, tipo: "nota", x: 0, y: 0, w: 260, ...extra });

beforeEach(() => {
  m.cards = [card("velho", { titulo: "Tema velho", em: 1 }), card("novo", { titulo: "Tema novo", em: 5 }), card("sub", { pai: "velho", titulo: "Um subtópico", em: 2 }), card("subsub", { pai: "sub", titulo: "Mais fundo", em: 3 })];
  m.papel = "dono"; m.forum = true; m.chamadas = []; localStorage.clear();
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    m.chamadas.push({ url, method: init?.method, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (url.includes("contagem=1")) return new Response(JSON.stringify({ contagem: { velho: 2 } }));
    if (url.includes("/comentarios?cardId")) return new Response(JSON.stringify({ comentarios: [{ id: "c1", cardId: "velho", userId: "g", nome: "Giulia", imagem: null, texto: "Boa!", parentId: null, em: "2026-12-06T10:00:00Z" }] }));
    if (url.includes("/videos?cardId")) return new Response(JSON.stringify({ videos: [] }));
    if (url.endsWith("/fixar")) return new Response(JSON.stringify({ board: { id: "b1", rev: 2, cards: [] } }));
    if (url.includes("/videos")) return new Response(JSON.stringify({ video: { vid: `v${m.chamadas.length}`, id: m.chamadas.length > 3 ? "bbbbbbbbbbb" : "aaaaaaaaaaa", titulo: "Aula", status: "sugerido", em: "2026-12-06T10:00:00Z" } }), { status: 201 });
    return new Response("{}");
  }));
});
afterEach(() => { cleanup(); m.mudar.mockClear(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("o feed", () => {
  it("o tema mais novo em cima; os subcards embaixo do tema, recuados pelo nível", () => {
    const { container } = render(<BoardEstudos />);
    expect([...container.querySelectorAll("[data-tema]")].map((e) => e.getAttribute("data-tema"))).toEqual(["novo", "velho"]);
    const velho = container.querySelector('[data-tema="velho"]')!;
    expect([...velho.querySelectorAll("[data-forum-card]")].map((e) => [e.getAttribute("data-forum-card"), e.getAttribute("data-nivel")])).toEqual([["velho", "0"], ["sub", "1"], ["subsub", "2"]]);
  });
  it("com a flag desligada, abre o canvas de sempre", () => {
    m.forum = false;
    const { container } = render(<BoardEstudos />);
    expect(container.querySelector("[data-forum]")).toBeNull();
    expect(container.querySelector("[data-board-raiz]")).toBeTruthy();
  });
  it("'Ver como board' abre o canvas e lembra; 'Ver como fórum' volta", () => {
    render(<BoardEstudos />);
    fireEvent.click(screen.getByRole("button", { name: /Ver como board/ }));
    expect(localStorage.getItem("forum-visao:b1")).toBe("board");
    fireEvent.click(screen.getByRole("button", { name: /Ver como fórum/ }));
    expect(localStorage.getItem("forum-visao:b1")).toBe("forum");
  });
});

describe("criar", () => {
  it("Novo tema cria um card com `em` e sem pai", () => {
    render(<BoardEstudos />);
    fireEvent.click(screen.getByRole("button", { name: "Novo tema" }));
    fireEvent.change(screen.getByLabelText("Título do tema"), { target: { value: "Fotossíntese" } });
    fireEvent.click(screen.getByRole("button", { name: "Publicar" }));
    const c = m.mudar.mock.calls[0][0][0];
    expect(c).toMatchObject({ tipo: "estudo", titulo: "Fotossíntese" });
    expect(c.pai).toBeUndefined(); expect(typeof c.em).toBe("number");
  });
  it("o + do card: Subtópico cria um filho; Perguntar à IA chama a IA", async () => {
    const { container } = render(<BoardEstudos />);
    const novo = container.querySelector('[data-forum-card="novo"]') as HTMLElement;
    fireEvent.click(within(novo).getByRole("button", { name: "Acrescentar" }));
    fireEvent.click(within(novo).getByRole("menuitem", { name: "Subtópico" }));
    fireEvent.change(within(novo).getByLabelText("Subtópico"), { target: { value: "Clorofila" } });
    fireEvent.click(within(novo).getByRole("button", { name: "Criar subtópico" }));
    expect(m.mudar.mock.calls[0][0][0]).toMatchObject({ tipo: "nota", pai: "novo", titulo: "Clorofila" });
    fireEvent.click(within(novo).getByRole("button", { name: "Acrescentar" }));
    fireEvent.click(within(novo).getByRole("menuitem", { name: "Perguntar à IA" }));
    fireEvent.change(within(novo).getByLabelText(/perguntar à IA/i), { target: { value: "Por que verde?" } });
    fireEvent.click(within(novo).getByRole("button", { name: "Perguntar" }));
    await waitFor(() => expect(m.conversar).toHaveBeenCalledWith("novo", "Por que verde?"));
  });
  it("quem só lê não vê lixeira nem Subtópico, mas comenta e pede vídeo", () => {
    m.papel = "leitor";
    const { container } = render(<BoardEstudos />);
    expect(screen.queryByRole("button", { name: /Apagar/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Novo tema" })).toBeNull();
    const novo = container.querySelector('[data-forum-card="novo"]') as HTMLElement;
    fireEvent.click(within(novo).getByRole("button", { name: "Acrescentar" }));
    expect(within(novo).queryByRole("menuitem", { name: "Subtópico" })).toBeNull();
    expect(within(novo).getByRole("menuitem", { name: "Vídeo de referência" })).toBeTruthy();
  });
});

describe("apagar com Desfazer", () => {
  it("apagar um tema leva os subcards; Desfazer antes do tempo não apaga nada no servidor", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const { container } = render(<BoardEstudos />);
    fireEvent.click(within(container.querySelector('[data-forum-card="velho"]') as HTMLElement).getByRole("button", { name: "Apagar tema" }));
    expect(screen.getByText(/“Tema velho” apagado com 2 subcards/)).toBeTruthy();
    expect(container.querySelector('[data-forum-card="sub"]')).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Desfazer" }));
    act(() => { vi.advanceTimersByTime(7000); });
    expect(m.mudar).not.toHaveBeenCalled();
    expect(container.querySelector('[data-forum-card="sub"]')).toBeTruthy();
  });
  it("sem desfazer, depois do tempo apaga o tema e a subárvore", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const { container } = render(<BoardEstudos />);
    fireEvent.click(within(container.querySelector('[data-forum-card="velho"]') as HTMLElement).getByRole("button", { name: "Apagar tema" }));
    act(() => { vi.advanceTimersByTime(6100); });
    expect(m.mudar).toHaveBeenCalledTimes(1);
    expect(m.mudar.mock.calls[0][1]).toEqual(["velho", "sub", "subsub"]);
  });
});

describe("comentários e vídeo", () => {
  it("o 💬 mostra a contagem e abre a discussão", async () => {
    const { container } = render(<BoardEstudos />);
    const velho = container.querySelector('[data-forum-card="velho"]') as HTMLElement;
    const botao = await within(velho).findByRole("button", { name: "Comentários (2)" });
    fireEvent.click(botao);
    expect(await within(velho).findByText("Boa!")).toBeTruthy();
    fireEvent.change(within(velho).getByLabelText("Escrever um comentário"), { target: { value: "Concordo" } });
    fireEvent.click(within(velho).getByRole("button", { name: "Comentar" }));
    await waitFor(() => expect(m.chamadas.some((c) => c.method === "POST" && c.url.endsWith("/comentarios") && c.body.texto === "Concordo" && c.body.cardId === "velho")).toBe(true));
  });
  it("o modal de vídeo pede um vídeo, 'Não serviu' + motivo pede outro, e fixa no tema", async () => {
    const { container } = render(<BoardEstudos />);
    const novo = container.querySelector('[data-forum-card="novo"]') as HTMLElement;
    fireEvent.click(within(novo).getByRole("button", { name: "Acrescentar" }));
    fireEvent.click(within(novo).getByRole("menuitem", { name: "Vídeo de referência" }));
    const modal = await screen.findByRole("dialog");
    await within(modal).findByTitle("Aula");
    expect(m.chamadas.find((c) => c.method === "POST" && c.url.endsWith("/videos"))?.body).toEqual({ cardId: "novo" });
    fireEvent.click(within(modal).getByRole("button", { name: /Não serviu/ }));
    fireEvent.change(within(modal).getByLabelText(/O que faltou/), { target: { value: "mais curto" } });
    fireEvent.click(within(modal).getByRole("button", { name: "Pedir outro" }));
    await waitFor(() => expect(m.chamadas.filter((c) => c.method === "POST" && c.url.endsWith("/videos")).at(-1)?.body).toEqual({ cardId: "novo", motivo: "mais curto" }));
    fireEvent.click(await within(modal).findByRole("button", { name: /Fixar no tema/ }));
    await waitFor(() => expect(m.chamadas.some((c) => c.url.endsWith("/fixar"))).toBe(true));
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
