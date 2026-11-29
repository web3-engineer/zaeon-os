// @vitest-environment jsdom
/** A aba Pedidos do Marketplace (P2): cards na ordem da API, Apoiar, e "Pedir um estudo" abrindo a conversa com a Aura. */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, renderHook } from "@testing-library/react";
import PedidosVitrine, { usePedidosVitrine } from "./PedidosVitrine";

const C = (slug: string, apoios: number, apoiando = false) => ({ slug, titulo: `Tema ${slug}`, descricao: "", nicho: "", status: "aberto", apoios, autor: "Ana", quest: null, apoiando });
let resposta: { status: number; body: any };
let chamadas: { url: string; metodo: string }[];

beforeEach(() => {
  sessionStorage.clear(); chamadas = [];
  resposta = { status: 200, body: { pedidos: [C("b", 3), C("a", 1)], podePedirNoChat: true, podeApoiar: true } };
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const metodo = init?.method ?? "GET";
    chamadas.push({ url: String(url), metodo });
    if (metodo === "POST") return { ok: true, status: 200, json: async () => ({ apoios: 2, apoiando: true }) };
    return { ok: resposta.status < 400, status: resposta.status, json: async () => resposta.body };
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function Tela() {
  const estado = usePedidosVitrine();
  return <PedidosVitrine estado={estado} />;
}

describe("usePedidosVitrine", () => {
  it("404 → desligado", async () => {
    resposta = { status: 404, body: {} };
    const h = renderHook(() => usePedidosVitrine());
    await waitFor(() => expect(h.result.current.pronto).toBe(true));
    expect(h.result.current.ligado).toBe(false);
  });
});

describe("<PedidosVitrine />", () => {
  it("cards na ordem da API; Apoiar manda o POST e atualiza o número", async () => {
    render(<Tela />);
    const titulos = await screen.findAllByRole("heading", { level: 4 });
    expect(titulos.map((h) => h.textContent)).toEqual(["Tema b", "Tema a"]);
    fireEvent.click(screen.getAllByRole("button", { name: /Apoiar/ })[1]!);
    await waitFor(() => expect(screen.getByText("2 pedindo")).toBeTruthy());
    expect(chamadas.some((c) => c.url === "/api/estudos/pedidos/a/apoiar" && c.metodo === "POST")).toBe(true);
  });
  it("'Pedir um estudo' abre a conversa com a Aura já escrita", async () => {
    const tabs: string[] = [];
    const ouvir = (e: Event) => tabs.push((e as CustomEvent<string>).detail);
    window.addEventListener("zaeon:set-tab", ouvir);
    render(<Tela />);
    fireEvent.click(await screen.findByRole("button", { name: "Pedir um estudo" }));
    window.removeEventListener("zaeon:set-tab", ouvir);
    expect(tabs).toEqual(["mensagens"]);
    expect(JSON.parse(sessionStorage.getItem("zaeon.mensagens.abrir")!)).toEqual({ agentKey: "aura", texto: "Quero pedir um estudo sobre " });
  });
  it("sem poder pedir pelo chat → sem o botão; lista vazia → convite pro primeiro", async () => {
    resposta = { status: 200, body: { pedidos: [], podePedirNoChat: false } };
    render(<Tela />);
    expect(await screen.findByText("Nenhum pedido aberto ainda. Peça o primeiro.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Pedir um estudo" })).toBeNull();
  });
});

describe("revisão #889", () => {
  it("anônimo: sem botão Apoiar; no lugar, o convite pra entrar", async () => {
    resposta = { status: 200, body: { pedidos: [C("b", 3)], podePedirNoChat: false, podeApoiar: false } };
    render(<Tela />);
    await screen.findAllByRole("heading", { level: 4 });
    expect(screen.queryByRole("button", { name: /Apoiar/ })).toBeNull();
    expect(screen.getByText("Entre na sua conta para apoiar pedidos.")).toBeTruthy();
  });
  it("com ?pedido=<slug>, a lista pede esse pedido junto", async () => {
    const h = renderHook(() => usePedidosVitrine("zk-proofs"));
    await waitFor(() => expect(h.result.current.pronto).toBe(true));
    expect(chamadas[0]!.url).toBe("/api/estudos/pedidos?pedido=zk-proofs");
  });
});

describe("P4 · assumir", () => {
  it("'Assumir' só quando posso; clicar faz o POST e o card vira 'Você assumiu'", async () => {
    resposta = { status: 200, body: { pedidos: [{ ...C("x", 2), podeAssumir: true }, { ...C("y", 1), podeAssumir: false }], podePedirNoChat: true, podeApoiar: true } };
    (globalThis.fetch as any).mockImplementation(async (url: string, init?: RequestInit) => {
      const metodo = init?.method ?? "GET";
      chamadas.push({ url: String(url), metodo });
      if (String(url).endsWith("/assumir")) return { ok: true, status: 200, json: async () => ({ assumidoAte: "2026-12-12T12:00:00.000Z" }) };
      if (metodo === "POST") return { ok: true, status: 200, json: async () => ({ apoios: 2, apoiando: true }) };
      return { ok: true, status: 200, json: async () => resposta.body };
    });
    render(<Tela />);
    const botoes = await screen.findAllByRole("button", { name: "Assumir" });
    expect(botoes).toHaveLength(1);
    fireEvent.click(botoes[0]!);
    await screen.findByText(/Você assumiu — publique com selo até 12\/12/);
    expect(chamadas.some((c) => c.url === "/api/estudos/pedidos/x/assumir" && c.metodo === "POST")).toBe(true);
  });
  it("assumido por outra pessoa → mostra quem e até quando, sem Apoiar nem Assumir", async () => {
    resposta = { status: 200, body: { pedidos: [{ ...C("z", 3), status: "assumido", responsavel: "Bia", assumidoAte: "2026-12-12T12:00:00.000Z", assumidoPorMim: false }], podePedirNoChat: false, podeApoiar: true } };
    render(<Tela />);
    expect(await screen.findByText(/Assumido por Bia até 12\/12/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Apoiar|Assumir/ })).toBeNull();
  });
});
