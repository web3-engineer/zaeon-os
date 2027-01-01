// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import ImportarReferencias from "./ImportarReferencias";
import type { SavedCitation } from "@/lib/useSavedCitations";

afterEach(cleanup);
const RIS = "TY  - JOUR\nAU  - Costa, Ana\nTI  - Águas do semiárido\nPY  - 2019\nDO  - 10.5555/xyz\nER  - \nTY  - JOUR\nAU  - Lima, Beto\nTI  - Solos\nPY  - 2020\nDO  - 10.5555/solo\nER  - ";
const arquivo = (texto: string, nome = "biblioteca.ris") => { const f = new File([texto], nome, { type: "text/plain" }); if (!f.text) Object.defineProperty(f, "text", { value: async () => texto }); return f; };

describe("trazer referências de um gerenciador", () => {
  it("começa fechado; o arquivo escolhido vira citações salvas, só as novas, e o recado conta", async () => {
    const salvar = vi.fn<(c: SavedCitation) => void>();
    const { container } = render(<ImportarReferencias jaSalvas={["10.5555/xyz"]} salvar={salvar} agora={() => 42} />);
    expect(container.querySelector("details")!.hasAttribute("open")).toBe(false);
    fireEvent.change(container.querySelector("input[type=file]")!, { target: { files: [arquivo(RIS)] } });
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("2 referências lidas (RIS), 1 nova."));
    expect(salvar).toHaveBeenCalledTimes(1); expect(salvar.mock.calls[0][0]).toMatchObject({ id: "10.5555/solo", title: "Solos", savedAt: 42 });
  });
  it("com citações salvas, oferece baixar em BibTeX e em RIS; sem nenhuma, não oferece", () => {
    const criar = vi.fn((_b: Blob) => "blob:x"); Object.assign(URL, { createObjectURL: criar, revokeObjectURL: vi.fn() });
    const c: SavedCitation = { id: "10.5555/xyz", abnt: "COSTA, A.", title: "Águas", authors: ["Ana Costa"], year: 2019, savedAt: 1 };
    const vazio = render(<ImportarReferencias jaSalvas={[]} salvar={vi.fn()} />);
    expect(vazio.container.querySelector("[data-levar-referencias]")).toBeNull(); cleanup();
    render(<ImportarReferencias jaSalvas={[c.id]} salvar={vi.fn()} citacoes={[c]} />);
    fireEvent.click(screen.getByRole("button", { name: "Baixar em BibTeX (.bib)", hidden: true })); fireEvent.click(screen.getByRole("button", { name: "Baixar em RIS (.ris)", hidden: true }));
    expect(criar).toHaveBeenCalledTimes(2); expect(criar.mock.calls[0][0].size).toBeGreaterThan(20);
  });
  it("arquivo que não é BibTeX nem RIS não salva nada e diz o que fazer", async () => {
    const salvar = vi.fn(), { container } = render(<ImportarReferencias jaSalvas={[]} salvar={salvar} />);
    fireEvent.change(container.querySelector("input[type=file]")!, { target: { files: [arquivo("só um texto", "notas.txt")] } });
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("BibTeX (.bib) ou RIS (.ris)"));
    expect(salvar).not.toHaveBeenCalled();
  });
});
