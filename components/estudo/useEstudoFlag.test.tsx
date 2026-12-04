// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { useEstudoFlag, useEstudoCursoFlag, _zerarFlagEstudo } from "./useEstudoFlag";

function Mostra({ id, curso }: { id: string; curso?: boolean }) {
  const a = useEstudoFlag(), c = useEstudoCursoFlag();
  const f = curso ? c : a;
  return <span data-testid={id}>{f === null ? "carregando" : f ? "ligada" : "desligada"}</span>;
}
const ok = (b: unknown) => ({ ok: true, status: 200, json: async () => b }) as Response;

afterEach(() => { cleanup(); vi.restoreAllMocks(); _zerarFlagEstudo(); });

describe("useEstudoFlag", () => {
  it("null enquanto carrega; pergunta ao servidor UMA vez por página", async () => {
    const f = vi.spyOn(globalThis, "fetch").mockResolvedValue(ok({ ligado: true }));
    render(<><Mostra id="a" /><Mostra id="b" /></>);
    expect(screen.getByTestId("a").textContent).toBe("carregando");
    await waitFor(() => expect(screen.getByTestId("a").textContent).toBe("ligada"));
    expect(screen.getByTestId("b").textContent).toBe("ligada");
    cleanup();
    render(<Mostra id="c" />);
    expect(screen.getByTestId("c").textContent).toBe("ligada");
    expect(f).toHaveBeenCalledTimes(1);
    expect(String(f.mock.calls[0]![0])).toBe("/api/estudo/flag");
  });

  it("falha na rede = desligada", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("sem rede"));
    render(<Mostra id="a" />);
    await waitFor(() => expect(screen.getByTestId("a").textContent).toBe("desligada"));
  });

  it("curso: lido da MESMA resposta (curso: true); sem o campo = desligada", async () => {
    const f = vi.spyOn(globalThis, "fetch").mockResolvedValue(ok({ ligado: true, curso: true }));
    render(<><Mostra id="a" /><Mostra id="c" curso /></>);
    await waitFor(() => expect(screen.getByTestId("c").textContent).toBe("ligada"));
    expect(f).toHaveBeenCalledTimes(1);
    cleanup(); _zerarFlagEstudo(); f.mockResolvedValue(ok({ ligado: true }));
    render(<Mostra id="d" curso />);
    await waitFor(() => expect(screen.getByTestId("d").textContent).toBe("desligada"));
  });
});
