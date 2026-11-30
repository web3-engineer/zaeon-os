// @vitest-environment jsdom
/** Marketplace · o editor do curso: preço fora de US$ 5–20 não publica; o erro do servidor aparece. */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import EditorCurso from "./EditorCurso";

const MOD = { titulo: "Módulo 1", estudo: "e".repeat(250), prova: [] };
let patch: { status: number; body: any };
let chamadas: { url: string; metodo: string; body?: any }[];
beforeEach(() => {
  chamadas = []; patch = { status: 200, body: { ok: true } };
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const metodo = init?.method ?? "GET";
    chamadas.push({ url: String(url), metodo, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (metodo === "POST") return { ok: true, status: 201, json: async () => ({ slug: "contas" }) };
    if (metodo === "PATCH") return { ok: patch.status < 400, status: patch.status, json: async () => patch.body };
    return { ok: true, status: 200, json: async () => ({ curso: { slug: "contas", titulo: "Contas", resumo: "", precoUsd: 10, status: "rascunho" }, souAutor: true, modulosCrus: [MOD, MOD, MOD] }) };
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("<EditorCurso />", () => {
  it("gera o rascunho e mostra os módulos pra editar", async () => {
    render(<EditorCurso pesquisaSlug="contas-na-solana" onFechar={() => {}} />);
    expect((await screen.findAllByDisplayValue("Módulo 1")).length).toBe(3);
    expect(chamadas[0]).toMatchObject({ url: "/api/mercado/cursos", metodo: "POST", body: { pesquisa: "contas-na-solana" } });
  });
  it("preço 25 → não publica e avisa", async () => {
    render(<EditorCurso pesquisaSlug="contas-na-solana" onFechar={() => {}} />);
    const preco = await screen.findByLabelText(/Preço/);
    fireEvent.change(preco, { target: { value: "25" } });
    fireEvent.click(screen.getByRole("button", { name: /Publicar no Marketplace/ }));
    expect(await screen.findByText(/US\$ 5 a US\$ 20/)).toBeTruthy();
    expect(chamadas.some((c) => c.metodo === "PATCH")).toBe(false);
  });
  it("o erro do servidor aparece", async () => {
    patch = { status: 422, body: { error: "Módulo 1: a prova precisa de 3 a 5 perguntas." } };
    render(<EditorCurso pesquisaSlug="contas-na-solana" onFechar={() => {}} />);
    await screen.findByLabelText(/Preço/);
    fireEvent.click(screen.getByRole("button", { name: /Publicar no Marketplace/ }));
    expect(await screen.findByText(/a prova precisa de 3 a 5 perguntas/)).toBeTruthy();
  });
});
