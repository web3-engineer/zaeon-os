// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import CadeiaDePassos from "./CadeiaDePassos";

afterEach(cleanup);
const poe = (r: RegExp, v: string) => fireEvent.change(screen.getByLabelText(r), { target: { value: v } });
describe("cadeia de passos, na tela", () => {
  it("começa fechada e vazia; a cadeia mostra as etapas e o resultado; erro explica e mantém o que já rodou", () => {
    const { container } = render(<CadeiaDePassos />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(screen.queryByRole("status")).toBeNull();
    poe(/^Texto/, "10:01 ERRO banco\n10:02 info api\n10:03 ERRO api\n10:04 erro banco"); expect(screen.queryByRole("status")).toBeNull();
    poe(/^Passos, como/, "filtrar erro | coluna 3 | contar");
    expect([...container.querySelectorAll("[data-etapas] > li")].map((l) => l.textContent)).toEqual(["filtrar erro: 3 linhas", "coluna 3: 3 linhas", "contar: 2 linhas"]);
    expect(screen.getByRole("status").textContent).toBe("Sobraram 2 linhas."); expect(container.querySelector("[data-resultado]")!.textContent).toBe("2\tbanco\n1\tapi");
    poe(/^Passos, como/, "filtrar erro | apagar"); expect(screen.getByRole("alert").textContent).toMatch(/^Não conheço o passo apagar/); expect(container.querySelectorAll("[data-etapas] > li")).toHaveLength(1); expect(container.querySelector("[data-resultado]")).toBeNull();
    poe(/^Passos, como/, "primeiros 1"); expect(screen.getByRole("status").textContent).toBe("Sobrou 1 linha.");
    poe(/^Passos, como/, "filtrar nada"); expect(screen.getByRole("status").textContent).toBe("Não sobrou nenhuma linha.");
  });
});
