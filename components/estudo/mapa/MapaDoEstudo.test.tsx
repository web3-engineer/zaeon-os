// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, waitFor, within } from "@testing-library/react";
import MapaDoEstudo, { MapaDoEstudoAberto, PRAZO_MAPA_MS, RELER_MAPA_MS } from "./MapaDoEstudo";
import { EXEMPLOS_MAPA } from "@/lib/estudo/mapa/exemplos";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); });
beforeEach(() => localStorage.clear());

const codigo = EXEMPLOS_MAPA[0].mapa;

describe("MapaDoEstudo", () => {
  it("leitor de tela: o mapa é um grupo e os nós são botões com o nome", async () => {
    const { findByRole } = render(<MapaDoEstudo mapa={codigo} userId={null} />);
    const grupo = await findByRole("group", { name: `Mapa: ${codigo.titulo}` });
    expect(within(grupo).getByRole("button", { name: "webhook.ts" })).toBeTruthy();
  });
  it("o botão Visão troca o desenho (o painel não fica à vista)", async () => {
    const { getByRole, queryByRole, getAllByRole, container } = render(<MapaDoEstudo mapa={codigo} userId="u1" />);
    expect(queryByRole("radiogroup")).toBeNull();
    fireEvent.click(getByRole("button", { name: "Visão" }));
    expect(getByRole("radiogroup", { name: "Estilo do mapa" })).toBeTruthy();
    await waitFor(() => expect(container.querySelector('svg[data-estilo="engrenagens"]')).not.toBeNull());
    fireEvent.click(getAllByRole("radio").find((r) => r.getAttribute("aria-label") === "Anéis")!);
    expect(container.querySelector('svg[data-estilo="aneis"]')).not.toBeNull();
  });
  it("clicar num nó abre a ficha com o nome inteiro e o estado em português", async () => {
    const { container, findByRole } = render(<MapaDoEstudo mapa={codigo} userId={null} nomeDoAutor={(id) => (id === "g" ? "Giulia" : undefined)} />);
    const webhook = codigo.nos.find((n) => n.nome === "webhook.ts")!;
    await waitFor(() => expect(container.querySelector(`[data-no="${webhook.id}"]`)).not.toBeNull());
    fireEvent.click(container.querySelector(`[data-no="${webhook.id}"]`)!);
    const ficha = await findByRole("complementary", { name: "Ficha do nó" });
    expect(ficha.textContent).toContain("webhook.ts");
    expect(ficha.textContent).toContain("Fazendo agora");
    expect(ficha.textContent).toContain("Giulia");
  });
});

const URL_MAPA = "/api/estudo/e1/mapa";
const urlDe = (input: unknown) => String(input instanceof Request ? input.url : input);
const resposta = (titulo = "Anatomia do crânio", feitas = ["l1"]) => new Response(JSON.stringify({
  eu: "u1", feitas,
  estudo: { titulo, arvore: [{ id: "m1", tipo: "modulo", titulo: "Ossos", filhos: [{ id: "l1", tipo: "licao", titulo: "Frontal", filhos: [] }, { id: "l2", tipo: "licao", titulo: "Parietal", filhos: [] }] }] },
  arquivos: [{ noId: "l1", autorId: "u2", criadoEm: 1 }],
}), { status: 200 });

describe("MapaDoEstudoAberto", () => {
  it("monta o mapa da rota LEVE do estudo certo", async () => {
    const f = vi.fn(async (input: unknown) => (urlDe(input) === URL_MAPA ? resposta() : new Response("x", { status: 404 })));
    vi.stubGlobal("fetch", f);
    const { findByRole, container } = render(<MapaDoEstudoAberto estudoId="e1" />);
    expect(await findByRole("heading", { name: "Anatomia do crânio" })).toBeTruthy();
    await waitFor(() => expect(container.querySelector('[data-no="l2"]')).not.toBeNull());
    expect(f.mock.calls.every(([u]) => urlDe(u) === URL_MAPA)).toBe(true);
  });
  it("falhou: avisa e deixa tentar de novo (no mesmo endereço)", async () => {
    const f = vi.fn(async (_input: unknown) => new Response("x", { status: 500 }));
    vi.stubGlobal("fetch", f);
    const { findByText, getByRole } = render(<MapaDoEstudoAberto estudoId="e1" />);
    expect(await findByText("Não deu para montar o mapa.")).toBeTruthy();
    fireEvent.click(getByRole("button", { name: "Tentar de novo" }));
    await waitFor(() => expect(f).toHaveBeenCalledTimes(2));
    expect(f.mock.calls.map(([u]) => urlDe(u))).toEqual([URL_MAPA, URL_MAPA]);
  });
  it("pedido que nunca responde: depois do prazo, \"Tentar de novo\"", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.stubGlobal("fetch", vi.fn((_u: unknown, init?: RequestInit) => new Promise<Response>((_ok, falha) => {
      init?.signal?.addEventListener("abort", () => falha(new DOMException("abortado", "AbortError")));
    })));
    const { findByText, getByText } = render(<MapaDoEstudoAberto estudoId="e1" />);
    expect(getByText("Montando o mapa…")).toBeTruthy();
    await vi.advanceTimersByTimeAsync(PRAZO_MAPA_MS + 10);
    expect(await findByText("Não deu para montar o mapa.")).toBeTruthy();
  });
  it("mapa aberto relê o estudo e mostra o que o grupo mudou", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let titulo = "Antes";
    const f = vi.fn(async (_u: unknown) => resposta(titulo));
    vi.stubGlobal("fetch", f);
    const { findByRole } = render(<MapaDoEstudoAberto estudoId="e1" />);
    expect(await findByRole("heading", { name: "Antes" })).toBeTruthy();
    titulo = "Depois";
    await vi.advanceTimersByTimeAsync(RELER_MAPA_MS + 10);
    expect(await findByRole("heading", { name: "Depois" })).toBeTruthy();
  });
});

describe("MapaDoEstudoAberto com o estudo gerado (fatia 2)", () => {
  it("resposta com mapa desenha as partes do projeto; lição vazia em geração gira", async () => {
    const arvore = ["Fundamento", "Prova de conceito"].map((t, i) => ({ id: `m${i}`, tipo: "modulo", titulo: t, filhos: [{ id: `l${i}`, tipo: "licao", titulo: `L${i}`, filhos: [] }] }));
    const corpo = { eu: "u1", feitas: [], arquivos: [{ noId: "l0", autorId: "u1", criadoEm: 1 }],
      estudo: { titulo: "API", arvore, coletivo: true, geracao: { estado: "gerando", total: 2, feitas: 1, falhas: 0, ordem: ["l0", "l1"], objetivos: {} },
        mapa: { partes: [{ nome: "app/", tipo: "pasta", fase: 1, filhos: [] }], tarefas: [] } } };
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(corpo), { status: 200 })));
    const { container } = render(<MapaDoEstudoAberto estudoId="e1" />);
    await waitFor(() => expect(container.querySelector('[data-no="parte-0"]')).not.toBeNull());
    expect(container.querySelector('[data-no="l1"]')!.closest(".z-gerando")).not.toBeNull();
    expect(container.querySelector('[data-no="l0"]')!.closest(".z-gerando")).toBeNull();
  });
});
