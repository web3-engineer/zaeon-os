// @vitest-environment jsdom
/**
 * #919: o "Compartilhar" do board — um botão só com Convidar, Copiar link de leitura (o antigo menu "Link", #901 item 14)
 * e Quem está no board, com "Remover" e "Desfazer" para o dono (item 5c).
 */
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import ConvitesBoard, { AVISO_LINK_MS, PRAZO_PEDIDO_MS, REMOVER_MS } from "./ConvitesBoard";

const LINK = "https://zaeon.com.br/research-lab?board=b&convite=tok";
const MEMBROS = [
  { userId: "dono1", nome: "Giulia", imagem: null, papel: "dono" },
  { userId: "u2", nome: "Susan", imagem: null, papel: "leitor" },
];
let chamadas: { url: string; init?: RequestInit }[] = [];
let respostaDelete = { ok: true };
beforeEach(() => {
  chamadas = []; respostaDelete = { ok: true };
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    chamadas.push({ url, init });
    if (url.endsWith("/membros")) return { ok: true, json: async () => ({ membros: MEMBROS }) };
    if (init?.method === "DELETE") return respostaDelete;
    return { ok: true, json: async () => ({}) };
  }));
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

function clipboard(ok: boolean) {
  const writeText = vi.fn(async () => { if (!ok) throw new Error("NotAllowedError"); });
  vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
  return writeText;
}
const abrir = () => fireEvent.click(screen.getByRole("button", { name: /compartilhar/i }));
const deletes = () => chamadas.filter((c) => c.init?.method === "DELETE").map((c) => c.url);

describe("#919 item 1: um botão Compartilhar", () => {
  it("o botão se chama Compartilhar (não existem mais Pessoas nem Link)", () => {
    render(<ConvitesBoard boardId="b" dono gerarLink={vi.fn()} />);
    expect(screen.getByRole("button", { name: /compartilhar/i })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^pessoas/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /^link$/i })).toBeNull();
  });

  it("o dono copia o link de leitura: Gerando link… na hora, um pedido só, e o aviso some depois", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const escrever = clipboard(true);
    let soltar!: (v: string) => void;
    const gerar = vi.fn(() => new Promise<string | null>((r) => { soltar = r; }));
    render(<ConvitesBoard boardId="b" dono gerarLink={gerar} />);
    abrir();
    fireEvent.click(screen.getByRole("button", { name: "Copiar link de leitura" }));
    const botao = screen.getByRole("button", { name: "Gerando link…" }) as HTMLButtonElement;
    expect(botao.disabled).toBe(true);
    fireEvent.click(botao);
    expect(gerar).toHaveBeenCalledTimes(1);
    await act(async () => { soltar(LINK); });
    expect(escrever).toHaveBeenCalledWith(LINK);
    expect(await screen.findByText("Link de leitura copiado — vale 7 dias.")).toBeTruthy();
    act(() => { vi.advanceTimersByTime(AVISO_LINK_MS + 10); });
    expect(screen.queryByText("Link de leitura copiado — vale 7 dias.")).toBeNull();
  });

  it("se o navegador recusar a cópia, o link fica num campo inteiro com Copiar", async () => {
    clipboard(false);
    render(<ConvitesBoard boardId="b" dono gerarLink={vi.fn(async () => LINK)} />);
    abrir();
    fireEvent.click(screen.getByRole("button", { name: "Copiar link de leitura" }));
    const campo = await screen.findByRole("textbox", { name: "Link de leitura" }) as HTMLInputElement;
    expect(campo.value).toBe(LINK);
    expect(screen.getByRole("button", { name: "Copiar" })).toBeTruthy();
  });

  it("sem link, ou com erro no pedido: avisa e não fica preso em Gerando link…", async () => {
    render(<ConvitesBoard boardId="b" dono gerarLink={vi.fn(async () => { throw new Error("rede"); })} />);
    abrir();
    fireEvent.click(screen.getByRole("button", { name: "Copiar link de leitura" }));
    expect(await screen.findByText("Não consegui gerar o link agora. Tente de novo.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Copiar link de leitura" })).toBeTruthy();
  });

  it("quem não é dono não vê o link nem a busca, só quem está no board", async () => {
    render(<ConvitesBoard boardId="b" dono={false} />);
    abrir();
    await screen.findByText("Susan");
    expect(screen.queryByRole("button", { name: "Copiar link de leitura" })).toBeNull();
    expect(screen.queryByPlaceholderText("Buscar pelo nome")).toBeNull();
  });
});

describe("#919 item 5c: tirar uma pessoa do board", () => {
  it("o dono vê Remover em cada pessoa, menos nele mesmo; quem não é dono não vê nenhum", async () => {
    const { unmount } = render(<ConvitesBoard boardId="b" dono />);
    abrir();
    await screen.findByText("Susan");
    expect(screen.getByRole("button", { name: "Remover Susan" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Remover Giulia" })).toBeNull();
    unmount();
    render(<ConvitesBoard boardId="b" dono={false} />);
    abrir();
    await screen.findByText("Susan");
    expect(screen.queryByRole("button", { name: /^Remover/ })).toBeNull();
  });

  it("Remover tira da lista na hora; o DELETE só vai quando o Desfazer some", async () => {
    render(<ConvitesBoard boardId="b" dono />);
    abrir();
    await screen.findByText("Susan");
    vi.useFakeTimers();
    fireEvent.click(screen.getByRole("button", { name: "Remover Susan" }));
    expect(screen.getByText("Susan saiu do board")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Remover Susan" })).toBeNull();
    expect(deletes()).toEqual([]);
    await act(async () => { vi.advanceTimersByTime(REMOVER_MS + 10); });
    expect(deletes()).toEqual(["/api/estudos/board/b/pessoas?userId=u2"]);
  });

  it("Desfazer devolve a pessoa e nada é apagado", async () => {
    render(<ConvitesBoard boardId="b" dono />);
    abrir();
    await screen.findByText("Susan");
    vi.useFakeTimers();
    fireEvent.click(screen.getByRole("button", { name: "Remover Susan" }));
    fireEvent.click(screen.getByRole("button", { name: "Desfazer" }));
    expect(screen.getByRole("button", { name: "Remover Susan" })).toBeTruthy();
    await act(async () => { vi.advanceTimersByTime(REMOVER_MS + 10); });
    expect(deletes()).toEqual([]);
  });

  it("fechar a janela confirma a remoção; se o servidor recusar, avisa", async () => {
    respostaDelete = { ok: false };
    render(<ConvitesBoard boardId="b" dono />);
    abrir();
    await screen.findByText("Susan");
    fireEvent.click(screen.getByRole("button", { name: "Remover Susan" }));
    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
    await waitFor(() => expect(deletes()).toEqual(["/api/estudos/board/b/pessoas?userId=u2"]));
    abrir();
    expect(await screen.findByText("Susan")).toBeTruthy();
  });
});

describe("#919: a permissão em dois botões (não é mais lista do navegador)", () => {
  it("Pode ver | Pode editar à vista, Pode ver marcado, e o clique troca o que vai no convite", async () => {
    const f = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes("/pessoas?q=")) return { ok: true, json: async () => ({ pessoas: [{ id: "alvo", name: "Ana Silva", image: null, course: null }] }) };
      if (url.endsWith("/membros")) return { ok: true, json: async () => ({ membros: MEMBROS }) };
      if (init?.method === "POST") return { ok: true, json: async () => ({}) };
      return { ok: true, json: async () => ({}) };
    });
    vi.stubGlobal("fetch", f);
    render(<ConvitesBoard boardId="b" dono />);
    abrir();
    fireEvent.change(screen.getByPlaceholderText("Buscar pelo nome"), { target: { value: "Ana" } });
    const grupo = await screen.findByRole("group", { name: "Permissão de Ana Silva" });
    expect(screen.queryByRole("combobox")).toBeNull();
    const ver = within(grupo).getByRole("button", { name: "Pode ver" });
    const editar = within(grupo).getByRole("button", { name: "Pode editar" });
    expect(ver.getAttribute("aria-pressed")).toBe("true");
    expect(editar.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(editar);
    expect(editar.getAttribute("aria-pressed")).toBe("true");
    expect(ver.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(screen.getByRole("button", { name: "Convidar Ana Silva" }));
    await screen.findByText("Convite enviado para Ana Silva.");
    const post = f.mock.calls.find(([, op]) => op?.method === "POST")!;
    expect(JSON.parse(post[1]!.body as string)).toEqual({ userId: "alvo", papel: "editor" });
  });
  it("quem já está no board não tem os botões de permissão", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (url.includes("/pessoas?q=")) return { ok: true, json: async () => ({ pessoas: [{ id: "u2", name: "Susan", image: null, course: null }] }) };
      if (url.endsWith("/membros")) return { ok: true, json: async () => ({ membros: MEMBROS }) };
      return { ok: true, json: async () => ({}) };
    }));
    render(<ConvitesBoard boardId="b" dono />);
    abrir();
    fireEvent.change(screen.getByPlaceholderText("Buscar pelo nome"), { target: { value: "Sus" } });
    expect(await screen.findByText("Já está no board")).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Permissão de Susan" })).toBeNull();
  });
});

describe("revisão do #920: pedidos que travam e a lista depois de remover", () => {
  it("o link que não chega vira erro depois do prazo (não fica preso em Gerando link…)", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<ConvitesBoard boardId="b" dono gerarLink={() => new Promise<string | null>(() => {})} />);
    abrir();
    fireEvent.click(screen.getByRole("button", { name: /copiar link de leitura/i }));
    expect(screen.getByText(/Gerando link/)).toBeTruthy();
    await act(async () => { vi.advanceTimersByTime(PRAZO_PEDIDO_MS + 10); });
    expect(screen.queryByText(/Gerando link/)).toBeNull();
  });
  it("o DELETE que não responde volta a mostrar a pessoa, com o aviso", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.stubGlobal("fetch", vi.fn((url: string, init?: RequestInit) => {
      if (url.endsWith("/membros")) return Promise.resolve({ ok: true, json: async () => ({ membros: MEMBROS }) });
      if (init?.method === "DELETE") return new Promise((_, nao) => init.signal?.addEventListener("abort", () => nao(new Error("abort"))));
      return Promise.resolve({ ok: true, json: async () => ({}) });
    }));
    render(<ConvitesBoard boardId="b" dono />);
    abrir();
    fireEvent.click(await screen.findByRole("button", { name: "Remover Susan" }));
    await act(async () => { vi.advanceTimersByTime(REMOVER_MS + 10); });
    await act(async () => { vi.advanceTimersByTime(PRAZO_PEDIDO_MS + 10); });
    expect(await screen.findByText("Não consegui tirar Susan do board. Tente de novo.")).toBeTruthy();
    expect(screen.getByText("Susan")).toBeTruthy();
  });
  it("uma lista lida antes do DELETE terminar não traz de volta quem saiu", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let soltarDelete!: () => void, soltarLista: ((v: unknown) => void) | null = null, leituras = 0;
    vi.stubGlobal("fetch", vi.fn((url: string, init?: RequestInit) => {
      if (url.endsWith("/membros")) {
        leituras++;
        if (leituras === 1) return Promise.resolve({ ok: true, json: async () => ({ membros: MEMBROS }) });
        return new Promise((ok) => { soltarLista = ok; }); // a 2ª leitura sai antes do DELETE terminar e chega depois
      }
      if (init?.method === "DELETE") return new Promise((ok) => { soltarDelete = () => ok({ ok: true }); });
      return Promise.resolve({ ok: true, json: async () => ({}) });
    }));
    render(<ConvitesBoard boardId="b" dono />);
    abrir();
    fireEvent.click(await screen.findByRole("button", { name: "Remover Susan" }));
    abrir(); // fechar a janela confirma a remoção (o DELETE sai)
    abrir(); // e abrir de novo lê a lista enquanto o DELETE está em voo
    await waitFor(() => expect(soltarLista).not.toBeNull());
    await act(async () => { soltarDelete(); });
    await act(async () => { soltarLista!({ ok: true, json: async () => ({ membros: MEMBROS }) }); });
    expect(await screen.findByText("Giulia")).toBeTruthy();
    expect(screen.queryByText("Susan")).toBeNull();
  });
});
