// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { BarraBase } from "./MinhaBase";
import { pausadasNoArmazem } from "@/lib/rag/fontesEmPausa";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const armazem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };
const docs = [{ id: "d1", titulo: "Anatomia", nomeArquivo: "a.pdf", paginas: 10, status: "pronto", erro: null }, { id: "d2", titulo: "Fisiologia", nomeArquivo: "f.pdf", paginas: 5, status: "pronto", erro: null }];

describe("Minha base · pausa por documento", () => {
  it("pausar um documento grava no armazém, marca a linha e mostra a contagem no botão", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ documentos: docs }) })));
    const a = armazem();
    const { container, getByText } = render(<BarraBase envios={[]} versao={0} armazem={a} />);
    await waitFor(() => expect(getByText(/Minha base/)).toBeTruthy());
    fireEvent.click(getByText(/Minha base/));
    const botoes = container.querySelectorAll("button[data-pausar]");
    expect(botoes).toHaveLength(2); expect(container.querySelector("[data-em-pausa]")).toBeNull();
    fireEvent.click(botoes[0]);
    expect(pausadasNoArmazem(a)).toEqual(["d1"]);
    expect(container.querySelector("[data-em-pausa]")?.textContent).toContain("1 em pausa");
    expect(container.querySelector("li[data-doc='d1'] button[data-pausar]")?.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(container.querySelector("li[data-doc='d1'] button[data-pausar]")!);
    expect(pausadasNoArmazem(a)).toEqual([]); expect(container.querySelector("[data-em-pausa]")).toBeNull();
  });
  it("sem armazém, a lista fica como era (sem botão de pausa)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ documentos: docs }) })));
    const { container, getByText } = render(<BarraBase envios={[]} versao={0} />);
    await waitFor(() => expect(getByText(/Minha base/)).toBeTruthy());
    fireEvent.click(getByText(/Minha base/));
    expect(container.querySelectorAll("li[data-doc]")).toHaveLength(2); expect(container.querySelector("button[data-pausar]")).toBeNull();
  });
});
