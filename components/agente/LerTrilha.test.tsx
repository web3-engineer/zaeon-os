// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import LerTrilha from "./LerTrilha";

afterEach(cleanup);
const A = JSON.stringify({ status: "falhou", erro: "timeout", eventos: [{ t: 0, fase: "plano", rotulo: "Decidir" }, { t: 500, fase: "busca", rotulo: "Buscar fontes", agente: "pesquisador" }, { t: 8500, fase: "busca", rotulo: "Erro ao ler a fonte" }] });
const B = JSON.stringify([{ t: 0, fase: "plano", rotulo: "Decidir" }, { t: 500, fase: "busca", rotulo: "Buscar fontes" }, { t: 3500, fase: "fim", rotulo: "Entregar" }]);
describe("ler a trilha, na tela", () => {
  it("começa fechada e vazia; mostra o resumo, onde parou, as fases e os lentos; compara com a segunda; lixo vira recado", () => {
    const { container } = render(<LerTrilha />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(screen.queryByRole("status")).toBeNull();
    fireEvent.change(screen.getByLabelText("Trilha"), { target: { value: A } });
    expect(screen.getByRole("status").textContent).toBe("3 passos em 8,5 s, falhou; a fase “busca” ficou com 94% do tempo."); expect(container.querySelector("[data-parou]")!.textContent).toBe("Parou no passo 3 (busca): Erro ao ler a fonte. Erro: timeout");
    expect([...container.querySelectorAll("[data-fases] li")].map((l) => l.textContent)).toEqual(["busca 2 passos8,0 s", "plano 1 passo500 ms"]); expect(container.querySelector("[data-lentos] li")!.textContent).toBe("2. Buscar fontes pesquisador8,0 s"); expect(container.querySelector("[data-comparacao]")).toBeNull();
    fireEvent.change(screen.getByLabelText("Segunda trilha, para comparar"), { target: { value: B } });
    expect(container.querySelector("[data-comparacao] p")!.textContent).toBe("A segunda foi 5,0 s mais rápida (59%); a maior diferença está na fase “busca” (−5,0 s).");
    fireEvent.change(screen.getByLabelText("Trilha"), { target: { value: "nada" } }); expect(screen.getByRole("alert").textContent).toContain("Isto não é JSON."); expect(screen.queryByRole("status")).toBeNull();
  });
});
