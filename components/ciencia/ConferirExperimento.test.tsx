// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import ConferirExperimento from "./ConferirExperimento";

afterEach(cleanup);
describe("conferência de código de experimento, na tela", () => {
  it("começa fechada e vazia; código com problemas mostra o que barra e o que pede atenção, com a linha", () => {
    const { container } = render(<ConferirExperimento />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(screen.queryByRole("status")).toBeNull();
    fireEvent.change(screen.getByLabelText("Código"), { target: { value: "accuracy = 0.953\nscaler.fit(X_test)\nidx = random.sample(r, 3)" } });
    expect(screen.getByRole("status").textContent).toBe("2 pontos barram o resultado; 1 pede atenção.");
    expect(container.querySelector("[data-gravidade=bloqueia]")!.textContent).toContain("Linha 1, métrica escrita à mão: accuracy recebe o número 0.953 direto, sem ser calculado a partir dos dados.accuracy = 0.953"); expect(container.querySelector("[data-gravidade=bloqueia]")!.textContent).toContain("Linha 2, ajuste nos dados de teste");
    expect(container.querySelector("[data-gravidade=atencao]")!.textContent).toContain("Linha 3, sorteio sem semente"); expect(screen.getByRole("button", { name: "Copiar a conferência" })).toBeTruthy();
  });
  it("código honesto diz que não achou nada, sem prometer que está certo", () => {
    const { container } = render(<ConferirExperimento />);
    fireEvent.change(screen.getByLabelText("Código"), { target: { value: "acc = model.score(X_test, y_test)\nprint(f\"acc {acc}\")" } });
    expect(screen.getByRole("status").textContent).toBe("Li 2 linhas e não achei nenhum dos problemas que procuro."); expect(container.querySelector("[data-gravidade]")).toBeNull(); expect(screen.queryByRole("button", { name: "Copiar a conferência" })).toBeNull(); expect(container.textContent).toContain("passar aqui não prova que o experimento está certo");
  });
});
