// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import React from "react";
import ConvitesBoard from "./ConvitesBoard";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("convites do board", () => {
  it("avisa se a caixa de convites falhar e permite tentar novamente", async () => {
    let tentativas = 0;
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (url !== "/api/estudos/convites") throw new Error("Unexpected request");
      tentativas++;
      return tentativas === 1 ? { ok: false } : { ok: true, json: async () => ({ convites: [] }) };
    }));
    render(<ConvitesBoard boardId="meu" dono={false} abrir={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /pessoas/i }));
    expect(await screen.findByText("Não foi possível carregar os convites.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
    expect(await screen.findByText("Nenhum convite pendente.")).toBeTruthy();
  });
  it("informa quando a busca por nome não encontra ninguém", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => url === "/api/estudos/convites"
      ? { ok: true, json: async () => ({ convites: [] }) }
      : { ok: true, json: async () => ({ pessoas: [] }) }));
    render(<ConvitesBoard boardId="meu" dono abrir={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /pessoas/i }));
    fireEvent.change(screen.getByPlaceholderText("Buscar pelo nome"), { target: { value: "Pessoa inexistente" } });
    expect(await screen.findByText("Nenhuma pessoa encontrada." )).toBeTruthy();
  });
  it("distingue falha na busca de uma busca sem resultados", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => url === "/api/estudos/convites"
      ? { ok: true, json: async () => ({ convites: [] }) }
      : { ok: false }));
    render(<ConvitesBoard boardId="meu" dono abrir={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /pessoas/i }));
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
    render(<ConvitesBoard boardId="meu" dono abrir={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /pessoas/i }));
    fireEvent.change(screen.getByPlaceholderText("Buscar pelo nome"), { target: { value: "Ana" } });
    fireEvent.change(await screen.findByLabelText("Permissão de Ana Silva"), { target: { value: "editor" } });
    fireEvent.click(screen.getByRole("button", { name: "Convidar Ana Silva" }));
    await screen.findByText("Convite enviado para Ana Silva.");
    const chamada = fetcher.mock.calls.find(([url, op]) => url.endsWith("/pessoas") && op?.method === "POST")!;
    expect(JSON.parse(chamada[1]!.body as string)).toEqual({ userId: "alvo", papel: "editor" });
  });
  it("opens an accepted board for the invited person", async () => {
    const abrir = vi.fn();
    const fetcher = vi.fn(async (url: string, options?: RequestInit) => {
      if (url === "/api/estudos/convites") return { ok: true, json: async () => ({ convites: [{ id: "i", boardId: "b", titulo: "Biologia", de: "Ana", papel: "editor" }] }) };
      if (url === "/api/estudos/convites/i" && options?.method === "POST") return { ok: true };
      if (url.endsWith("/membros")) return { ok: true, json: async () => ({ membros: [] }) };
      throw new Error(`Unexpected request ${url}`);
    });
    vi.stubGlobal("fetch", fetcher);
    render(<ConvitesBoard boardId="meu" dono={false} abrir={abrir} />);
    fireEvent.click(await screen.findByRole("button", { name: /pessoas/i }));
    fireEvent.click(await screen.findByRole("button", { name: "Aceitar" }));
    await waitFor(() => expect(abrir).toHaveBeenCalledWith("b"));
    const aceite = fetcher.mock.calls.find(([url, op]) => url === "/api/estudos/convites/i" && op?.method === "POST")!;
    expect(JSON.parse(aceite[1]!.body as string)).toEqual({ aceitar: true });
  });
});
