// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import ChatMarkdown from "@/components/study/ChatMarkdown";

const SIM = { titulo: "Reta", x: { rotulo: "Tempo", unidade: "s", faixa: [0, 10] }, y: { rotulo: "Espaço", unidade: "m" }, parametros: [{ nome: "v", rotulo: "Velocidade", unidade: "m/s", min: 0, max: 10, valor: 2 }], curvas: [{ expr: "v*x", rotulo: "Espaço" }] };
const COD = { lang: "python", codigo: "a = 1\nprint(a)", passos: [{ linhas: [1], explica: "Guarda o valor." }, { linhas: [2], explica: "Mostra o valor." }] };
const bloco = (l: string, o: unknown) => `\`\`\`${l}\n${JSON.stringify(o)}\n\`\`\``;

describe("```simulacao", () => {
  it("mexer no controle muda o valor lido, deixa a curva de antes à vista, e dá para voltar", () => {
    const { container } = render(<ChatMarkdown text={bloco("simulacao", SIM)} />);
    expect(screen.getByText("10 m")).toBeTruthy(); // 2 m/s em 5 s
    expect(container.querySelector("[data-antes]")).toBeNull();
    fireEvent.change(screen.getByRole("slider", { name: /Velocidade/ }), { target: { value: "6" } });
    expect(screen.getByText("30 m")).toBeTruthy();
    expect(container.querySelector("[data-antes]")).toBeTruthy();
    fireEvent.change(screen.getByRole("slider", { name: "Tempo" }), { target: { value: "1" } });
    expect(screen.getByText("60 m")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Voltar ao começo" }));
    expect(screen.getByText("20 m")).toBeTruthy();
  });
  it("o que não vale diz por quê", () => {
    render(<ChatMarkdown text={bloco("simulacao", { ...SIM, curvas: [] })} />);
    expect(screen.getByText(/não tem curva/)).toBeTruthy();
  });
});

describe("```codigo-passos", () => {
  it("acende as linhas do passo e anda pelo botão e pelo teclado, sem sair das pontas", () => {
    const { container } = render(<ChatMarkdown text={bloco("codigo-passos", COD)} />);
    const acesas = () => [...container.querySelectorAll("[data-acesa]")].map((e) => e.getAttribute("data-linha"));
    expect(acesas()).toEqual(["1"]);
    expect(screen.getByRole("button", { name: "Passo anterior" })).toHaveProperty("disabled", true);
    fireEvent.click(screen.getByRole("button", { name: "Próximo passo" }));
    expect(acesas()).toEqual(["2"]);
    expect(screen.getByText("Mostra o valor.")).toBeTruthy();
    fireEvent.keyDown(container.querySelector("[data-codigo-passos]")!, { key: "ArrowLeft" });
    expect(acesas()).toEqual(["1"]);
  });
});
