// @vitest-environment jsdom
// #901 itens 05 e 06: quem está no board; convite com foto, botão próprio e "Pode ver" como padrão
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { act } from "@testing-library/react";
import ConvitesBoard, { PERMISSAO_PADRAO, PRAZO_MEMBROS_MS, iniciais } from "./ConvitesBoard";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); });

const membros = [
  { userId: "u1", nome: "Giulia Fernanda", imagem: null, papel: "dono" },
  { userId: "u2", nome: "Ana Souza", imagem: "https://exemplo.com/ana.png", papel: "editor" },
  { userId: "u3", nome: "Bruno Lima", imagem: null, papel: "leitor" },
];
function servidor(extra: (url: string, op?: RequestInit) => unknown = () => undefined) {
  const f = vi.fn(async (url: string, op?: RequestInit) => {
    const r = extra(url, op); if (r) return r;
    if (url === "/api/estudos/convites") return { ok: true, json: async () => ({ convites: [] }) };
    if (url.endsWith("/membros")) return { ok: true, json: async () => ({ membros }) };
    if (url.includes("/pessoas?q=")) return { ok: true, json: async () => ({ pessoas: [
      { id: "aaaaaa70d947", name: "Don Martinez", image: null, course: "Engenharia de Software" },
      { id: "bbbbbba4c786", name: "Don Martinez", image: null, course: "Ciência de Dados" },
      { id: "u3", name: "Bruno Lima", image: null, course: null },
    ] }) };
    if (url.endsWith("/pessoas") && op?.method === "POST") return { ok: true };
    throw new Error(`Unexpected request ${url}`);
  });
  vi.stubGlobal("fetch", f);
  return f;
}

describe("05. quem está no board", () => {
  it("lista as pessoas com o papel de cada uma", async () => {
    servidor();
    render(<ConvitesBoard boardId="b" dono abrir={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /pessoas/i }));
    expect(await screen.findByText("Giulia Fernanda")).toBeTruthy();
    expect(screen.getByText("Dono")).toBeTruthy();
    expect(screen.getByText("Pode editar")).toBeTruthy();
    expect(screen.getByText("Pode ver")).toBeTruthy();
  });
  it("quem não é dono também vê a lista (sem a busca)", async () => {
    servidor();
    render(<ConvitesBoard boardId="b" dono={false} abrir={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /pessoas/i }));
    expect(await screen.findByText("Ana Souza")).toBeTruthy();
    expect(screen.queryByPlaceholderText("Buscar pelo nome")).toBeNull();
  });
  it("se a lista falhar, avisa e deixa tentar de novo", async () => {
    let vez = 0;
    servidor((url) => (url.endsWith("/membros") && vez++ === 0 ? { ok: false } : undefined));
    render(<ConvitesBoard boardId="b" dono abrir={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /pessoas/i }));
    expect(await screen.findByText("Não foi possível ler quem está no board.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByText("Bruno Lima")).toBeTruthy();
  });
});

describe("06. convite com foto, botão próprio e Pode ver", () => {
  it("clicar no nome não convida; o botão Convidar manda Pode ver (leitor) por padrão", async () => {
    const f = servidor();
    render(<ConvitesBoard boardId="b" dono abrir={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /pessoas/i }));
    fireEvent.change(screen.getByPlaceholderText("Buscar pelo nome"), { target: { value: "marti" } });
    const botoes = await screen.findAllByRole("button", { name: "Convidar Don Martinez" });
    expect(botoes).toHaveLength(2);
    fireEvent.click(screen.getByText("Engenharia de Software · 70d947"));
    expect(f.mock.calls.some(([, op]) => op?.method === "POST")).toBe(false);
    fireEvent.click(botoes[1]!);
    await screen.findByText("Convite enviado para Don Martinez.");
    const post = f.mock.calls.find(([, op]) => op?.method === "POST")!;
    expect(JSON.parse(post[1]!.body as string)).toEqual({ userId: "bbbbbba4c786", papel: PERMISSAO_PADRAO });
    expect(PERMISSAO_PADRAO).toBe("leitor");
  });
  it("mostra o curso e o código para diferenciar pessoas com o mesmo nome, e as iniciais sem foto", async () => {
    servidor();
    render(<ConvitesBoard boardId="b" dono abrir={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /pessoas/i }));
    fireEvent.change(screen.getByPlaceholderText("Buscar pelo nome"), { target: { value: "marti" } });
    expect(await screen.findByText("Ciência de Dados · a4c786")).toBeTruthy();
    expect(screen.getAllByText("DM").length).toBeGreaterThanOrEqual(2);
  });
  it("quem já está no board aparece como tal, sem botão de convidar", async () => {
    servidor();
    render(<ConvitesBoard boardId="b" dono abrir={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /pessoas/i }));
    await screen.findByText("Bruno Lima");
    fireEvent.change(screen.getByPlaceholderText("Buscar pelo nome"), { target: { value: "marti" } });
    expect(await screen.findByText("Já está no board")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Convidar Bruno Lima" })).toBeNull();
  });
  it("iniciais: duas primeiras palavras; sem nome, ?", () => {
    expect(iniciais("ana maria souza")).toBe("AM");
    expect(iniciais("  Bruno ")).toBe("B");
    expect(iniciais("")).toBe("?");
    expect(iniciais(null)).toBe("?");
  });
});

describe("revisão do #903", () => {
  it("não oferece convite antes da lista de quem está no board chegar", async () => {
    let soltar: () => void = () => {};
    servidor((url) => (url.endsWith("/membros") ? new Promise((r) => { soltar = () => r({ ok: true, json: async () => ({ membros }) }); }) : undefined));
    render(<ConvitesBoard boardId="b" dono abrir={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /pessoas/i }));
    fireEvent.change(screen.getByPlaceholderText("Buscar pelo nome"), { target: { value: "marti" } });
    expect(await screen.findAllByText("Lendo…")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Convidar Bruno Lima" })).toBeNull();
    await act(async () => { soltar(); });
    expect(await screen.findByText("Já está no board")).toBeTruthy();
  });
  it("a lista de um board antigo que chega atrasada não aparece no board novo", async () => {
    const pendentes: Record<string, (v: unknown) => void> = {};
    servidor((url) => { const id = url.endsWith("/membros") ? url.split("/")[4] : null; return id ? new Promise((r) => { pendentes[id] = r; }) : undefined; });
    const { rerender } = render(<ConvitesBoard boardId="b1" dono abrir={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /pessoas/i }));
    rerender(<ConvitesBoard boardId="b2" dono abrir={vi.fn()} />);
    await act(async () => { pendentes.b1!({ ok: true, json: async () => ({ membros: [{ userId: "x", nome: "Do board antigo", imagem: null, papel: "editor" }] }) }); });
    expect(screen.queryByText("Do board antigo")).toBeNull();
    await act(async () => { pendentes.b2!({ ok: true, json: async () => ({ membros }) }); });
    expect(await screen.findByText("Giulia Fernanda")).toBeTruthy();
  });
  it("se a lista não chegar no prazo, mostra o erro com Tentar de novo", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    servidor((url, op) => (url.endsWith("/membros") ? new Promise((_, rej) => { op?.signal?.addEventListener("abort", () => rej(new Error("abort"))); }) : undefined));
    render(<ConvitesBoard boardId="b" dono abrir={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /pessoas/i }));
    await act(async () => { vi.advanceTimersByTime(PRAZO_MEMBROS_MS + 100); });
    expect(await screen.findByText("Não foi possível ler quem está no board.")).toBeTruthy();
  });
  it("a permissão escolhida num board não vai junto pro outro", async () => {
    const f = servidor();
    const { rerender } = render(<ConvitesBoard boardId="b1" dono abrir={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /pessoas/i }));
    fireEvent.change(screen.getByPlaceholderText("Buscar pelo nome"), { target: { value: "marti" } });
    fireEvent.change((await screen.findAllByLabelText("Permissão de Don Martinez"))[0]!, { target: { value: "editor" } });
    rerender(<ConvitesBoard boardId="b2" dono abrir={vi.fn()} />);
    fireEvent.click((await screen.findAllByRole("button", { name: "Convidar Don Martinez" }))[0]!);
    await screen.findByText("Convite enviado para Don Martinez.");
    const post = f.mock.calls.find(([, op]) => op?.method === "POST")!;
    expect(JSON.parse(post[1]!.body as string).papel).toBe("leitor");
  });
});
