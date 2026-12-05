// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import React from "react";
import ConvitesBoard from "./ConvitesBoard";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("convites do board", () => {
  it("#919 item 11: os convites recebidos saem daqui (estão no Perfil) e a janela não busca convites", async () => {
    const fetcher = vi.fn(async (url: string) => {
      if (url.endsWith("/membros")) return { ok: true, json: async () => ({ membros: [] }) };
      throw new Error(`Unexpected request ${url}`);
    });
    vi.stubGlobal("fetch", fetcher);
    render(<ConvitesBoard boardId="meu" dono={false} />);
    fireEvent.click(screen.getByRole("button", { name: /compartilhar/i }));
    await screen.findByText("Quem está no board");
    expect(screen.queryByText("Convites recebidos")).toBeNull();
    expect(fetcher.mock.calls.some(([url]) => url === "/api/estudos/convites")).toBe(false);
  });
  it("informa quando a busca por nome não encontra ninguém", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => url === "/api/estudos/convites"
      ? { ok: true, json: async () => ({ convites: [] }) }
      : { ok: true, json: async () => ({ pessoas: [] }) }));
    render(<ConvitesBoard boardId="meu" dono />);
    fireEvent.click(screen.getByRole("button", { name: /compartilhar/i }));
    fireEvent.change(screen.getByPlaceholderText("Buscar pelo nome"), { target: { value: "Pessoa inexistente" } });
    expect(await screen.findByText("Nenhuma pessoa encontrada." )).toBeTruthy();
  });
  it("distingue falha na busca de uma busca sem resultados", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => url === "/api/estudos/convites"
      ? { ok: true, json: async () => ({ convites: [] }) }
      : { ok: false }));
    render(<ConvitesBoard boardId="meu" dono />);
    fireEvent.click(screen.getByRole("button", { name: /compartilhar/i }));
    fireEvent.change(screen.getByPlaceholderText("Buscar pelo nome"), { target: { value: "Ana" } });
    expect(await screen.findByText("Não foi possível buscar pessoas. Tente novamente." )).toBeTruthy();
  });
  it("busca pelo nome e envia a permissão escolhida", async () => {
    const fetcher = vi.fn(async (url: string, options?: RequestInit) => {
      if (url === "/api/estudos/convites") return { ok: true, json: async () => ({ convites: [] }) };
      if (url.includes("/pessoas?q=")) return { ok: true, json: async () => ({ pessoas: [{ id: "alvo", name: "Ana Silva", course: "Biologia" }] }) };
      if (url.endsWith("/pessoas") && options?.method === "POST") return { ok: true };
      if (url.endsWith("/membros")) return { ok: true, json: async () => ({ membros: [] }) };
      throw new Error(`Unexpected request ${url}`);
    });
    vi.stubGlobal("fetch", fetcher);
    render(<ConvitesBoard boardId="meu" dono />);
    fireEvent.click(screen.getByRole("button", { name: /compartilhar/i }));
    fireEvent.change(screen.getByPlaceholderText("Buscar pelo nome"), { target: { value: "Ana" } });
    fireEvent.click(within(await screen.findByRole("group", { name: "Permissão de Ana Silva" })).getByRole("button", { name: "Pode editar" }));
    fireEvent.click(screen.getByRole("button", { name: "Convidar Ana Silva" }));
    await screen.findByText("Convite enviado para Ana Silva.");
    const chamada = fetcher.mock.calls.find(([url, op]) => url.endsWith("/pessoas") && op?.method === "POST")!;
    expect(JSON.parse(chamada[1]!.body as string)).toEqual({ userId: "alvo", papel: "editor" });
  });
});
