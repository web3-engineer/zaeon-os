// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import MapaDoEstudo, { MapaDoEstudoAberto } from "./MapaDoEstudo";
import { EXEMPLOS_MAPA } from "@/lib/estudo/mapa/exemplos";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
beforeEach(() => localStorage.clear());

const codigo = EXEMPLOS_MAPA[0].mapa;

describe("MapaDoEstudo", () => {
  it("painel de visão troca o desenho", async () => {
    const { getByRole, getAllByRole, container } = render(<MapaDoEstudo mapa={codigo} userId="u1" />);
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

describe("MapaDoEstudoAberto", () => {
  it("monta o mapa da resposta do estudo", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      eu: "u1", feitas: ["l1"],
      estudo: { id: "e1", titulo: "Anatomia do crânio", rev: 1, status: "rascunho", arvore: [{ id: "m1", tipo: "modulo", titulo: "Ossos", filhos: [{ id: "l1", tipo: "licao", titulo: "Frontal", filhos: [] }, { id: "l2", tipo: "licao", titulo: "Parietal", filhos: [] }] }] },
      arquivos: [{ id: "a", noId: "l1", autorId: "u2", criadoEm: 1 }],
    }), { status: 200 })));
    const { findByRole, container } = render(<MapaDoEstudoAberto estudoId="e1" />);
    expect(await findByRole("heading", { name: "Anatomia do crânio" })).toBeTruthy();
    await waitFor(() => expect(container.querySelector('[data-no="l2"]')).not.toBeNull());
  });
  it("falhou: avisa e deixa tentar de novo", async () => {
    const f = vi.fn(async () => new Response("x", { status: 500 }));
    vi.stubGlobal("fetch", f);
    const { findByText, getByRole } = render(<MapaDoEstudoAberto estudoId="e1" />);
    expect(await findByText("Não deu para montar o mapa.")).toBeTruthy();
    fireEvent.click(getByRole("button", { name: "Tentar de novo" }));
    await waitFor(() => expect(f).toHaveBeenCalledTimes(2));
  });
});
