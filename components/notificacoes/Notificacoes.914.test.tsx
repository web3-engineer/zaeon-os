// @vitest-environment jsdom
/** #914: pop-up em qualquer página, selo que abre a lista pequena, e a lista do Perfil — com o provider de verdade. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import React from "react";

const nav = { push: vi.fn(), path: "/marketplace" };
vi.mock("next-auth/react", () => ({ useSession: () => ({ status: "authenticated", data: { user: { email: "g@x" } } }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: nav.push }), usePathname: () => nav.path }));
vi.mock("@/components/agents/AgentAvatar", () => ({ default: ({ nome }: { nome: string }) => <span>{nome?.[0]}</span> }));
vi.mock("@/lib/chat/conversasNav", () => ({ abrirEstudo: vi.fn() }));

import { NotificacoesProvider } from "./NotificacoesProvider";
import PopupNotificacoes, { posicaoAoLado } from "./PopupNotificacoes";
import SeloNotificacoes from "./SeloNotificacoes";
import NotificacoesPerfil from "./NotificacoesPerfil";

const pessoa = { id: "s".repeat(24), nome: "Susan", avatar: null };
const board = { chave: "board:b1", id: "b1", origem: "board", direcao: "recebido", status: "pendente", pessoa, texto: "Susan convidou você para o board “Sono” · pode editar", acao: true, em: Date.now(), respondidoEm: null, alvoId: "q1" };
const amizade = { ...board, chave: "amizade:a1", id: "a1", origem: "amizade", texto: "Rafael quer ser seu amigo", alvoId: null };
const historico = { ...board, chave: "board:h1", id: "h1", direcao: "enviado", status: "aceito", acao: false, texto: "João entrou no board “Cálculo I”" };

let itens: unknown[] = [];
let chamadas: { url: string; init?: RequestInit }[] = [];
beforeEach(() => {
  localStorage.clear();
  nav.push.mockReset(); nav.path = "/marketplace";
  chamadas = [];
  itens = [board, amizade, historico];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    chamadas.push({ url, init });
    if (url === "/api/notificacoes" && !init?.method) return { ok: true, json: async () => ({ itens, contador: itens.filter((i: any) => i.acao).length, sino: { vistoEm: null, limpoAte: null } }) };
    return { ok: true, status: 200, json: async () => ({ ok: true }) };
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const montar = (ui: React.ReactNode) => render(<NotificacoesProvider>{ui}<PopupNotificacoes /></NotificacoesProvider>);

describe("pop-up em qualquer página", () => {
  it("abre com o convite mais novo e Aceitar e abrir chama a rota do board e abre o board", async () => {
    montar(<p>Marketplace</p>);
    const pop = await screen.findByTestId("popup-notificacao");
    expect(pop.textContent).toContain("Sono");
    fireEvent.click(screen.getByRole("button", { name: "Aceitar e abrir" }));
    await waitFor(() => expect(chamadas.some((c) => c.url === "/api/estudos/convites/b1" && c.init?.method === "POST")).toBe(true));
    expect(JSON.parse(String(chamadas.find((c) => c.url === "/api/estudos/convites/b1")!.init!.body))).toEqual({ aceitar: true });
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/research-lab?tab=sala-de-estudos&board=q1"));
  });

  it("Ver depois não abre de novo a mesma notificação, nem depois de recarregar", async () => {
    const { unmount } = montar(<p />);
    await screen.findByTestId("popup-notificacao");
    fireEvent.click(screen.getByRole("button", { name: "Ver depois" }));
    // a próxima pendente (amizade) aparece; Ver depois nela também
    await waitFor(() => expect(screen.getByTestId("popup-notificacao").textContent).toContain("Rafael"));
    expect(screen.getByRole("button", { name: "Aceitar" })).toBeTruthy(); // amizade não tem o que abrir
    fireEvent.click(screen.getByRole("button", { name: "Ver depois" }));
    await waitFor(() => expect(screen.queryByTestId("popup-notificacao")).toBeNull());
    unmount();
    montar(<p />);
    await waitFor(() => expect(chamadas.filter((c) => c.url === "/api/notificacoes").length).toBeGreaterThan(1));
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    expect(screen.queryByTestId("popup-notificacao")).toBeNull();
  });

  it("Esc vale como Ver depois", async () => {
    montar(<p />);
    await screen.findByTestId("popup-notificacao");
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(screen.getByTestId("popup-notificacao").textContent).toContain("Rafael"));
  });

  it("Recusar na amizade chama a rota de amizade", async () => {
    itens = [amizade];
    montar(<p />);
    await screen.findByTestId("popup-notificacao");
    fireEvent.click(screen.getByRole("button", { name: "Recusar" }));
    await waitFor(() => expect(chamadas.some((c) => c.url === "/api/network/respond" && c.init?.method === "PATCH")).toBe(true));
    expect(JSON.parse(String(chamadas.find((c) => c.url === "/api/network/respond")!.init!.body))).toEqual({ requestId: "a1", status: "REJECTED" });
    expect(nav.push).not.toHaveBeenCalled();
  });
});

describe("selo no botão Perfil", () => {
  it("mostra o número e, no clique, a lista pequena com Ver todas no Perfil", async () => {
    const verTodas = vi.fn();
    montar(<SeloNotificacoes onVerTodas={verTodas}><button>Perfil</button></SeloNotificacoes>);
    const selo = await screen.findByTestId("selo-perfil");
    expect(selo.textContent).toBe("2");
    fireEvent.click(selo);
    const lista = await screen.findByTestId("lista-pequena");
    expect(lista.textContent).toContain("Rafael quer ser seu amigo");
    expect(lista.textContent).toContain("João entrou no board");
    // abrir a lista grava "visto" no sino
    await waitFor(() => expect(chamadas.some((c) => c.url === "/api/notificacoes" && c.init?.method === "POST" && String(c.init.body).includes("visto"))).toBe(true));
    fireEvent.click(screen.getByRole("button", { name: "Ver todas no Perfil" }));
    expect(verTodas).toHaveBeenCalled();
    expect(screen.queryByTestId("lista-pequena")).toBeNull();
  });

  it("sem nada novo, sem número", async () => {
    itens = [historico];
    montar(<SeloNotificacoes onVerTodas={() => {}}><button>Perfil</button></SeloNotificacoes>);
    await waitFor(() => expect(chamadas.length).toBeGreaterThan(0));
    expect(screen.queryByTestId("selo-perfil")).toBeNull();
  });
});

describe("lista no Perfil", () => {
  it("pendentes com Aceitar e Recusar, histórico com status, e Limpar", async () => {
    montar(<NotificacoesPerfil />);
    await waitFor(() => expect(screen.getByTestId("lista-notificacoes").textContent).toContain("Rafael"));
    const lista = screen.getByTestId("lista-notificacoes");
    expect(lista.textContent).toContain("Convites e notificações");
    expect(lista.textContent).toContain("aceito");
    fireEvent.click(screen.getByRole("button", { name: "Limpar" }));
    await waitFor(() => expect(chamadas.some((c) => c.init?.method === "POST" && String(c.init.body).includes("limpar"))).toBe(true));
  });

  it("vazia: Nenhuma notificação nova", async () => {
    itens = [];
    montar(<NotificacoesPerfil />);
    await waitFor(() => expect(screen.getByText("Nenhuma notificação nova.")).toBeTruthy());
  });
});

describe("posicaoAoLado", () => {
  it("ao lado da âncora visível; sem âncora (ou escondida no celular), canto de cima", () => {
    expect(posicaoAoLado({ top: 400, right: 70, width: 44, height: 44 }, 800)).toEqual({ top: 388, left: 84, seta: true });
    expect(posicaoAoLado({ top: 0, right: 0, width: 0, height: 0 }, 800)).toBeNull();
    expect(posicaoAoLado(null, 800)).toBeNull();
    expect(posicaoAoLado({ top: 790, right: 70, width: 44, height: 44 }, 800)!.top).toBe(620);
  });
});
