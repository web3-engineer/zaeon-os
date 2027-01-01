// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import DiffParaRevisao from "./DiffParaRevisao";

afterEach(cleanup);
describe("diff para revisão, na tela", () => {
  it("começa fechada e vazia; mostra o resumo, os sinais graves primeiro e os arquivos; texto que não é diff vira recado", () => {
    const { container } = render(<DiffParaRevisao />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(screen.queryByRole("status")).toBeNull();
    fireEvent.change(screen.getByLabelText("Diff"), { target: { value: "diff --git a/lib/a.ts b/lib/a.ts\n--- a/lib/a.ts\n+++ b/lib/a.ts\n@@ -1,2 +1,3 @@\n const a = 1;\n-export default a;\n+console.log(a);\n+export default a;\n" } });
    expect(screen.getByRole("status").textContent).toBe("1 arquivo, +2 −1; 2 sinais, 1 para olhar primeiro.");
    expect([...container.querySelectorAll("[data-sinais] li")].map((l) => `${l.getAttribute("data-grave")}:${l.textContent}`)).toEqual(["true:Um arquivo de código mudou e nenhum teste entrou no diff. lib/a.ts", "false:Saída de depuração esquecida. lib/a.ts:2"]);
    expect(container.querySelector("[data-arquivos] li")!.textContent).toBe("lib/a.ts +2 −1, alterado"); expect(screen.getByRole("button", { name: "Copiar o pedido de revisão" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Diff"), { target: { value: "isto não é um diff" } });
    expect(screen.getByRole("status").textContent).toBe("Não achei nenhum arquivo neste texto. Cole a saída de git diff."); expect(screen.queryByRole("button")).toBeNull();
  });
});
