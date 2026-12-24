// @vitest-environment jsdom
/** o chat direto da Sala: o hook de verdade (fetch simulado, sem Pusher) + as janelinhas (a Conversa simulada) */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/components/mensagens/Conversa", () => ({
  default: ({ item, onLida }: { item: { id: string; titulo: string }; onLida: (id: string) => void }) => (
    <div data-testid="conversa">conversa {item.id} com {item.titulo}<button type="button" onClick={() => onLida(item.id)}>li tudo</button></div>
  ),
}));

import GenteDoEstudo from "./GenteDoEstudo";
import JanelasDeChat, { quantasCabem } from "./JanelasDeChat";
import { useChatDaSala } from "./useChatDaSala";

const EST = "e".repeat(24), EU = "a".repeat(24), GI = "b".repeat(24), CANAL = "c".repeat(24);
const gente = [{ userId: EU, nome: "Don", imagem: null, papel: "dono" }, { userId: GI, nome: "Giulia", imagem: null, papel: "editor" }];

function servidor(o: { ligado?: boolean; conversas?: unknown[]; pessoaFalha?: boolean } = {}) {
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (url: any, init?: any) => {
    const u = String(url);
    if (u.includes("/gente")) return new Response(JSON.stringify({ gente, eu: EU }));
    if (u.includes("resumo=2")) return new Response(JSON.stringify(o.ligado === false ? { ligado: false } : { naoLidas: 0 }));
    if (u.endsWith("/api/mensagens")) return new Response(JSON.stringify({ agentes: [], conversas: o.conversas ?? [] }));
    if (u.endsWith("/api/mensagens/pessoa") && init?.method === "POST") {
      if (o.pessoaFalha) return new Response("{}", { status: 500 });
      return new Response(JSON.stringify({ item: { id: CANAL, tipo: "pessoa", chave: GI, titulo: "Giulia", avatar: null, ultima: null, naoLidas: 0 } }));
    }
    return new Response("{}", { status: 404 });
  });
}

function Sala({ auraAberta = false }: { auraAberta?: boolean }) {
  const chat = useChatDaSala(EST);
  return (
    <>
      <GenteDoEstudo gente={chat.gente} online={chat.online} naoLidas={chat.naoLidas} podeConversar={chat.ligado} onAbrir={(u) => void chat.abrir(u)} />
      <JanelasDeChat chat={chat} auraAberta={auraAberta} />
    </>
  );
}

beforeEach(() => { sessionStorage.clear(); Object.defineProperty(window, "innerWidth", { configurable: true, value: 1280 }); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("chat direto da Sala de Estudo", () => {
  it("mostra só os OUTROS; clicar na foto abre a conversa direta (POST com o estudo) numa janelinha", async () => {
    const f = servidor();
    render(<Sala />);
    const foto = await screen.findByRole("button", { name: "Conversar com Giulia" });
    expect(screen.queryByRole("button", { name: /Don/ })).toBeNull();
    fireEvent.click(foto);
    expect((await screen.findByTestId("conversa")).textContent).toContain(`conversa ${CANAL} com Giulia`);
    const post = f.mock.calls.find(([u, i]) => String(u).endsWith("/api/mensagens/pessoa") && (i as any)?.method === "POST");
    expect(JSON.parse((post![1] as any).body)).toEqual({ userId: GI, estudoId: EST });
    expect(JSON.parse(sessionStorage.getItem("zaeon.sala.janelas")!)).toEqual([{ userId: GI, aberta: true }]);
  });

  it("minimizar desmonta a conversa (não marca como lida) e deixa a barra; clicar na barra abre de novo", async () => {
    servidor();
    render(<Sala />);
    fireEvent.click(await screen.findByRole("button", { name: "Conversar com Giulia" }));
    await screen.findByTestId("conversa");
    fireEvent.click(screen.getByRole("button", { name: "Minimizar" }));
    expect(screen.queryByTestId("conversa")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Abrir a conversa com Giulia" }));
    expect(await screen.findByTestId("conversa")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Fechar a conversa com Giulia" }));
    expect(screen.queryByRole("region", { name: "Conversa com Giulia" })).toBeNull();
  });

  it("mensagem não lida dela: selo na foto e a barra aparece MINIMIZADA; ler zera o selo", async () => {
    servidor({ conversas: [{ id: CANAL, tipo: "pessoa", chave: GI, titulo: "Giulia", avatar: null, ultima: null, naoLidas: 2 }] });
    render(<Sala />);
    await screen.findByRole("button", { name: "Conversar com Giulia, 2 mensagens novas" });
    const barra = await screen.findByRole("button", { name: "Abrir a conversa com Giulia (2 novas)" });
    expect(screen.queryByTestId("conversa")).toBeNull();
    fireEvent.click(barra);
    fireEvent.click(await screen.findByRole("button", { name: "li tudo" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Conversar com Giulia" })).toBeTruthy());
  });

  it("a 1ª pergunta 'as Mensagens estão ligadas?' falhou: tenta de novo e a foto passa a abrir a conversa", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const f = servidor(), certo = f.getMockImplementation()!;
      let falhou = false;
      f.mockImplementation(async (u: any, i?: any) => {
        if (String(u).includes("resumo=2") && !falhou) { falhou = true; return new Response("", { status: 503 }); }
        return certo(u, i);
      });
      render(<Sala />);
      await waitFor(() => expect(falhou).toBe(true));
      expect(screen.queryByRole("button", { name: "Conversar com Giulia" })).toBeNull();
      await act(async () => { await vi.advanceTimersByTimeAsync(5_100); });
      fireEvent.click(await screen.findByRole("button", { name: "Conversar com Giulia" }));
      expect(await screen.findByTestId("conversa")).toBeTruthy();
    } finally { vi.useRealTimers(); }
  });
  it("Mensagens desligadas: foto sem clique, nenhuma janela, nenhum POST", async () => {
    const f = servidor({ ligado: false });
    render(<Sala />);
    const foto = await screen.findByRole("button", { name: "Giulia" });
    await act(async () => { await Promise.resolve(); });
    fireEvent.click(foto);
    expect(screen.queryByRole("region")).toBeNull();
    expect(f.mock.calls.some(([u]) => String(u).endsWith("/api/mensagens/pessoa"))).toBe(false);
  });

  it("recarregou com a janela guardada: busca a conversa de novo e reabre", async () => {
    sessionStorage.setItem("zaeon.sala.janelas", JSON.stringify([{ userId: GI, aberta: true }]));
    servidor();
    render(<Sala />);
    expect((await screen.findByTestId("conversa")).textContent).toContain("com Giulia");
  });

  it("janela guardada que não consegue reabrir: some e avisa (não fica em 'Abrindo…')", async () => {
    sessionStorage.setItem("zaeon.sala.janelas", JSON.stringify([{ userId: GI, aberta: true }]));
    servidor({ pessoaFalha: true });
    render(<Sala />);
    expect((await screen.findByRole("alert")).textContent).toContain("Não consegui reabrir");
    expect(screen.queryByRole("region", { name: "Conversa com Giulia" })).toBeNull();
  });

  it("celular com a conversa da Aura aberta: nenhuma janelinha cobre a tela", async () => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 400 });
    sessionStorage.setItem("zaeon.sala.janelas", JSON.stringify([{ userId: GI, aberta: false }]));
    servidor();
    render(<Sala auraAberta />);
    await screen.findByRole("button", { name: "Conversar com Giulia" });
    await act(async () => { await Promise.resolve(); });
    expect(screen.queryByRole("region", { name: "Conversa com Giulia" })).toBeNull();
  });
});

describe("quantasCabem", () => {
  it("cabe o que a largura comporta, ao menos 1; tela estreita = 1", () => {
    expect(quantasCabem(1440, 16)).toBe(4);
    expect(quantasCabem(1440, 376)).toBe(3);
    expect(quantasCabem(900, 376)).toBe(1);
    expect(quantasCabem(500, 16)).toBe(1);
  });
});

describe("#947 PR 2: a janela aberta cabe no quadro da sala (celular deitado)", () => {
  it("a altura conta do quadro (100%), não da tela (vh), e deixa o cabeçalho do estudo à vista", async () => {
    const { alturaAberta } = await import("./JanelasDeChat");
    expect(alturaAberta).not.toContain("vh");
    expect(alturaAberta).toContain("calc(100% - 56px)");
  });
  it("a barra com o nome e o × aparece na janela aberta", async () => {
    servidor();
    render(<Sala />);
    fireEvent.click(await screen.findByRole("button", { name: "Conversar com Giulia" }));
    await screen.findByTestId("conversa");
    expect(screen.getByRole("button", { name: "Fechar a conversa com Giulia" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Conversa com Giulia" }).getAttribute("style") ?? "").not.toContain("100vh");
  });
});
