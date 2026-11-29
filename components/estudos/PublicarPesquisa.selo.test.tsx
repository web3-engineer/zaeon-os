// @vitest-environment jsdom
/** P4 · "Publicar com selo" no modal: só com a flag; elegível começa o exame e abre o chat do Examiner. */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import PublicarPesquisa from "./PublicarPesquisa";

const W = { id: "c".repeat(24), title: "Contas na Solana" };
let estado: { status: number; body: any };
let inicio: { status: number; body: any };
let chamadas: { url: string; metodo: string; body?: any }[];

beforeEach(() => {
  sessionStorage.clear(); chamadas = [];
  estado = { status: 200, body: { trilha: { cursoId: "solana-basico", titulo: "Solana Blockchain Basics" }, elegivel: true, faltam: [] } };
  inicio = { status: 201, body: { canalId: "k", exameId: "e" } };
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const metodo = init?.method ?? "GET";
    chamadas.push({ url: String(url), metodo, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    const r = String(url).startsWith("/api/estudos/exame") ? (metodo === "POST" ? inicio : estado) : { status: 200, body: {} };
    return { ok: r.status < 400, status: r.status, json: async () => r.body };
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const abrir = () => render(<PublicarPesquisa work={W} onFechar={() => {}} onEnviado={() => {}} />);

describe("<PublicarPesquisa /> · com selo", () => {
  it("flag desligada (404) → o modal fica como antes, sem 'Publicar com selo'", async () => {
    estado = { status: 404, body: {} };
    abrir();
    await waitFor(() => expect(chamadas.some((c) => c.url.startsWith("/api/estudos/exame"))).toBe(true));
    expect(screen.queryByRole("button", { name: "Publicar com selo" })).toBeNull();
    expect(screen.getByRole("button", { name: "publicar" })).toBeTruthy();
  });
  it("elegível → o botão começa o exame e abre as Mensagens no Examiner", async () => {
    const tabs: string[] = [];
    const ouvir = (e: Event) => tabs.push((e as CustomEvent<string>).detail);
    window.addEventListener("zaeon:set-tab", ouvir);
    const fechar = vi.fn();
    render(<PublicarPesquisa work={W} onFechar={fechar} onEnviado={() => {}} />);
    expect(await screen.findByText(/Você concluiu a trilha Solana Blockchain Basics/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Publicar com selo" }));
    await waitFor(() => expect(tabs).toEqual(["mensagens"]));
    window.removeEventListener("zaeon:set-tab", ouvir);
    expect(chamadas.find((c) => c.metodo === "POST" && c.url === "/api/estudos/exame")!.body).toEqual({ workId: W.id, resumo: "", nicho: "" });
    expect(JSON.parse(sessionStorage.getItem("zaeon.mensagens.abrir")!)).toEqual({ agentKey: "examiner" });
    expect(fechar).toHaveBeenCalled();
  });
  it("não elegível → o que falta e 'Abrir a trilha'", async () => {
    estado = { status: 200, body: { trilha: { cursoId: "solana-basico", titulo: "Solana Blockchain Basics" }, elegivel: false, faltam: [{ id: "mod:8", titulo: "Devnet" }, { id: "mod:9", titulo: "Segurança" }] } };
    abrir();
    expect(await screen.findByText(/Faltam: Devnet, Segurança/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Abrir a trilha" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Publicar com selo" })).toBeNull();
  });
  it("sem trilha pro tema → explica e segue só o caminho sem selo", async () => {
    estado = { status: 200, body: { trilha: null, elegivel: false, faltam: [] } };
    abrir();
    expect(await screen.findByText(/Ainda não há trilha que habilite este tema/)).toBeTruthy();
  });
  it("erro do servidor ao começar (429) aparece no modal", async () => {
    inicio = { status: 429, body: { error: "Você chegou ao limite de exames de hoje (3 por trabalho, 6 no total). Volte amanhã." } };
    abrir();
    fireEvent.click(await screen.findByRole("button", { name: "Publicar com selo" }));
    expect(await screen.findByText("Você chegou ao limite de exames de hoje (3 por trabalho, 6 no total). Volte amanhã.")).toBeTruthy();
  });
});
