// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import ComparacaoCega from "./ComparacaoCega";
import { sortear } from "@/lib/agent/comparacaoCega";

afterEach(cleanup);
const semBA = [1, 2, 3, 4, 5, 6, 7, 8].find((s) => sortear(s) === "ba")!;
const votar = (c: HTMLElement, criterio: string, i: number) => fireEvent.click(c.querySelectorAll(`[data-criterio="${criterio}"] input`)[i]);
describe("comparação às cegas, na tela", () => {
  it("esconde os nomes até o voto fechar, revela na ordem certa, soma a rodada e recomeça", () => {
    const { container } = render(<ComparacaoCega semente={semBA} />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false);
    const comecar = screen.getByRole("button", { name: "Começar a revisão às cegas" }) as HTMLButtonElement; expect(comecar.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Nome do primeiro modelo"), { target: { value: "Opus" } }); fireEvent.change(screen.getByLabelText("Nome do segundo modelo"), { target: { value: "Sonnet" } });
    fireEvent.change(screen.getByLabelText("Pergunta ou lição"), { target: { value: "O que é entropia?" } });
    fireEvent.change(screen.getByLabelText("Resposta do primeiro modelo"), { target: { value: "Medida da desordem." } }); fireEvent.change(screen.getByLabelText("Resposta do segundo modelo"), { target: { value: "Medida da desordem." } });
    expect(container.querySelector("[data-avisos]")!.textContent).toBe("As duas respostas são iguais: não há o que comparar."); expect(comecar.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Resposta do segundo modelo"), { target: { value: "Quantos arranjos cabem." } }); expect(container.querySelector("[data-avisos]")).toBeNull();
    fireEvent.click(comecar);
    expect([...container.querySelectorAll("[data-resposta]")].map((s) => s.textContent)).toEqual(["Resposta 1Quantos arranjos cabem.", "Resposta 2Medida da desordem."]); expect(container.textContent).not.toContain("Opus");
    const revelar = screen.getByRole("button", { name: "Revelar quem escreveu" }) as HTMLButtonElement; expect(revelar.disabled).toBe(true);
    for (const c of ["correcao", "clareza", "completude"]) votar(container, c, 0); votar(container, "fontes", 2); expect(revelar.disabled).toBe(true); votar(container, "geral", 0); expect(revelar.disabled).toBe(false);
    fireEvent.click(revelar);
    expect([...container.querySelectorAll("[data-resposta] h3")].map((h) => h.textContent)).toEqual(["Resposta 1: Sonnet", "Resposta 2: Opus"]);
    expect(screen.getByRole("status").textContent).toBe("Você preferiu a resposta de Sonnet: 3 a 0 nos critérios contra Opus."); expect(container.querySelector("[data-placar]")!.textContent).toBe("1 rodada: Opus 0, Sonnet 1. Com menos de dez rodadas isto é só uma impressão, não uma medida.");
    expect((container.querySelector('[data-criterio="geral"]') as HTMLFieldSetElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Comparar outra pergunta" }));
    expect((screen.getByLabelText("Nome do primeiro modelo") as HTMLInputElement).value).toBe("Opus"); expect((screen.getByLabelText("Resposta do primeiro modelo") as HTMLTextAreaElement).value).toBe("");
  });
});
