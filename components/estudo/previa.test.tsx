// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import SalaEstudo from "./SalaEstudo";
import { ESTUDO_EXEMPLO } from "@/lib/estudo/exemplo";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("prévia /zz-estudo: revisão e publicação simuladas", () => {
  it("mostra os ajustes, revisa a pendente, publica e nunca chama a rede", async () => {
    const f = vi.spyOn(globalThis, "fetch");
    render(<SalaEstudo estudo={ESTUDO_EXEMPLO} />);

    // o Crânio (aberto) está em "ajustar": os problemas aparecem
    const ajustes = screen.getByRole("region", { name: "Ajustes pedidos pelo revisor" });
    expect(within(ajustes).getByText(/esfenoide é par/)).toBeTruthy();
    expect(screen.getAllByRole("img", { name: "Os agentes pediram ajustes" }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("img", { name: "Ainda sem revisão" }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("img", { name: "Revisada pelos agentes" })).toHaveLength(1);

    // revisar: 1 s depois a pendente fica aprovada
    fireEvent.click(await screen.findByRole("button", { name: "Revisar com os agentes" }));
    fireEvent.click(screen.getByRole("radio", { name: "Não" }));
    fireEvent.click(screen.getByRole("button", { name: "Revisar agora" }));
    await screen.findByText(/Revisando/);
    await screen.findByText(/aprovadas, 0 para ajustar/, {}, { timeout: 6000 });
    expect(screen.queryByRole("region", { name: "Ajustes pedidos pelo revisor" })).toBeNull();
    // Crânio, Coluna e Neurônio (as 3 lições com arquivo) aprovadas; as sem arquivo seguem pendentes
    expect(screen.getAllByRole("img", { name: "Revisada pelos agentes" })).toHaveLength(3);
    expect(screen.queryByRole("img", { name: "Os agentes pediram ajustes" })).toBeNull();

    // publicar
    fireEvent.click(await screen.findByRole("button", { name: "Publicar como curso" }));
    fireEvent.click(screen.getByRole("button", { name: "Publicar na vitrine" }));
    await waitFor(() => expect(screen.getByText("Publicado")).toBeTruthy(), { timeout: 3000 });
    expect(f).not.toHaveBeenCalled();
  }, 15000);
});
