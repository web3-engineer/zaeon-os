// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import VerDentroDoZip from "./VerDentroDoZip";
import { zipDeTeste } from "@/lib/arquivo/zipDeTeste";

afterEach(cleanup);
const escolher = (c: HTMLElement, bytes: Uint8Array, nome: string) => fireEvent.change(c.querySelector("[data-arquivo]")!, { target: { files: [new File([bytes.slice().buffer as ArrayBuffer], nome)] } });
describe("ver dentro de um ZIP, na tela", () => {
  it("nasce fechado; com um ZIP, mostra o resumo, os tipos, os avisos e a lista, e o filtro acha pelo nome", async () => {
    const { container } = render(<VerDentroDoZip />);
    expect((container.querySelector("[data-ver-zip]") as HTMLDetailsElement).open).toBe(false);
    const itens = [{ nome: "fotos/" , tam: 0, comp: 0 }, ...Array.from({ length: 9 }, (_, i) => ({ nome: `fotos/praia-${i}.jpg`, tam: 1024, comp: 1000 })), { nome: "../fora.txt" }];
    escolher(container, zipDeTeste(itens), "viagem.zip");
    await waitFor(() => expect(container.querySelector("[data-resumo]")).not.toBeNull());
    expect(container.querySelector("[data-resumo]")!.textContent).toBe("viagem.zip: 10 arquivos e 1 pasta, 9,0 KB ao extrair (8,8 KB compactados).");
    expect(container.querySelector("[data-tipos]")!.textContent).toBe("Por tipo: 9 jpg, 1 txt.");
    expect(container.querySelector("[data-avisos]")!.textContent).toContain("“..”");
    expect(container.querySelectorAll("[data-lista] tbody tr").length).toBe(11);
    fireEvent.change(container.querySelector("[data-filtro]")!, { target: { value: "PRAIA-3" } });
    expect(container.querySelectorAll("[data-lista] tbody tr").length).toBe(1); expect(container.querySelector("[data-contagem]")!.textContent).toBe("1 item.");
    fireEvent.change(container.querySelector("[data-filtro]")!, { target: { value: "nada disso" } });
    expect(container.querySelector("[data-contagem]")!.textContent).toBe("Nenhum item com esse nome.");
  });
  it("arquivo que não é ZIP: diz em palavras e não mostra lista; outro arquivo depois limpa o erro", async () => {
    const { container } = render(<VerDentroDoZip />);
    escolher(container, new TextEncoder().encode("apenas um texto qualquer, comprido o bastante"), "nota.txt");
    await waitFor(() => expect(container.querySelector("[data-erro]")).not.toBeNull());
    expect(container.querySelector("[data-erro]")!.textContent).toContain("não parece um ZIP"); expect(container.querySelector("[data-lista]")).toBeNull();
    escolher(container, zipDeTeste([{ nome: "a.txt" }]), "ok.zip");
    await waitFor(() => expect(container.querySelector("[data-resumo]")).not.toBeNull());
    expect(container.querySelector("[data-erro]")).toBeNull(); expect(container.querySelector("[data-filtro]")).toBeNull();
  });
});
