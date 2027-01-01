// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import FluxoComAprovacao from "./FluxoComAprovacao";

afterEach(cleanup);
const E = /^Etapas, uma por linha/;
describe("fluxo com etapas e aprovações, na tela", () => {
  it("começa fechado e vazio; o fluxo vira rodadas, o modo muda as paradas e a aprovação negada mostra o que cai", () => {
    const { container } = render(<FluxoComAprovacao />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(screen.queryByRole("status")).toBeNull();
    fireEvent.change(screen.getByLabelText(E), { target: { value: "coletar\ntreinar <- coletar [aprovar]\navaliar <- treinar\npublicar <- avaliar [aprovar]" } });
    expect(screen.getByRole("status").textContent).toBe("4 etapas em 4 rodadas; a execução para 2 vezes."); expect([...container.querySelectorAll("[data-rodadas] > li")].map((l) => l.textContent)).toEqual(["coletar", "treinar (para antes)", "avaliar", "publicar (para antes)"]);
    fireEvent.change(screen.getByLabelText("Quando parar para uma pessoa"), { target: { value: "automatico" } }); expect(screen.getByRole("status").textContent).toBe("4 etapas em 4 rodadas; a execução não para.");
    fireEvent.change(screen.getByLabelText("Quando parar para uma pessoa"), { target: { value: "passo" } }); expect(screen.getByRole("status").textContent).toContain("para 4 vezes");
    fireEvent.change(screen.getByLabelText("Se a aprovação for negada antes de"), { target: { value: "treinar" } }); expect(container.querySelector("[data-cai]")!.textContent).toBe("Deixam de rodar 3 etapas: treinar, avaliar, publicar. O que já foi feito antes continua feito.");
    fireEvent.change(screen.getByLabelText("Se a aprovação for negada antes de"), { target: { value: "publicar" } }); expect(container.querySelector("[data-cai]")!.textContent).toBe("Só publicar deixa de rodar. O que já foi feito antes continua feito.");
  });
  it("fluxo com círculo avisa e não oferece aprovação; texto vazio de etapas avisa", () => {
    const { container } = render(<FluxoComAprovacao />);
    fireEvent.change(screen.getByLabelText(E), { target: { value: "a <- b [aprovar]\nb <- a" } }); expect(screen.getByRole("status").textContent).toBe("2 etapas em 0 rodadas; a execução não para. O fluxo tem problemas a resolver."); expect(container.querySelector("[data-erros]")!.textContent).toContain("Dependência em círculo: a, b"); expect(container.querySelector("[data-se-negar]")).toBeNull();
    fireEvent.change(screen.getByLabelText(E), { target: { value: "<- x" } }); expect(screen.getByRole("alert").textContent).toMatch(/^Não reconheci nenhuma etapa/);
  });
});
