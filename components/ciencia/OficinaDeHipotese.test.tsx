// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import OficinaDeHipotese from "./OficinaDeHipotese";

afterEach(cleanup);
const por = (rotulo: string, v: string) => fireEvent.change(screen.getByLabelText(rotulo), { target: { value: v } });
describe("oficina de hipótese, na tela", () => {
  it("começa fechada e vazia; escreve as frases, lista os pontos graves primeiro e fica limpa quando a forma se completa", () => {
    const { container } = render(<OficinaDeHipotese />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(screen.queryByRole("status")).toBeNull();
    por("O fator (o que muda ou separa os grupos)", "Cafeína"); por("O desfecho (o que você espera ver mudar)", "o desempenho");
    expect(container.querySelector("[data-frases] dd")!.textContent).toBe("Cafeína aumenta o desempenho.");
    expect(screen.getByRole("status").textContent).toBe("3 pontos que impedem o teste e 1 ponto a apertar."); expect([...container.querySelectorAll("[data-pontos] li")].map((l) => l.getAttribute("data-grave"))).toEqual(["true", "true", "true", "false"]);
    por("Em quem ou em quê", "Adultos de 20 a 30 anos"); por("Comparado com o quê", "placebo"); por("O desfecho (o que você espera ver mudar)", "o tempo de reação"); por("Como o desfecho é medido", "milissegundos no teste de vigilância");
    fireEvent.change(screen.getByLabelText("Para que lado"), { target: { value: "diminui" } });
    expect([...container.querySelectorAll("[data-frases] dd")].map((d) => d.textContent)).toEqual(["Em adultos de 20 a 30 anos, cafeína diminui o tempo de reação em comparação com placebo, medido por milissegundos no teste de vigilância.", "Em adultos de 20 a 30 anos, cafeína não muda o tempo de reação em comparação com placebo, medido por milissegundos no teste de vigilância.", "Cai se milissegundos no teste de vigilância com cafeína não for menor do que com placebo, ou se a diferença couber na margem de erro."]);
    expect(screen.getByRole("status").textContent).toBe("A forma está completa: dá para testar e dá para derrubar."); expect(container.querySelector("[data-pontos]")).toBeNull();
  });
});
