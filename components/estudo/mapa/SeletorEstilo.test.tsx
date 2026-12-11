// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, renderHook, waitFor } from "@testing-library/react";
import SeletorEstilo from "./SeletorEstilo";
import { chaveEstilo, useEstiloMapa } from "./useEstiloMapa";

afterEach(cleanup);
beforeEach(() => localStorage.clear());

describe("SeletorEstilo", () => {
  it("é só um botão: a lista dos estilos não fica à vista até abrir, e fecha ao escolher ou no Esc", () => {
    const onChange = vi.fn();
    const { getByRole, queryByRole, getAllByRole, queryByText } = render(<SeletorEstilo valor="aneis" onChange={onChange} />);
    expect(queryByRole("radiogroup")).toBeNull();
    expect(queryByText("Painel de visão")).toBeNull();
    const botao = getByRole("button", { name: "Visão" });
    expect(botao.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(botao);
    expect(botao.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(getAllByRole("radio")[0]);
    expect(onChange).toHaveBeenLastCalledWith("engrenagens");
    expect(queryByRole("radiogroup")).toBeNull();
    fireEvent.click(botao);
    fireEvent.keyDown(getAllByRole("radio")[3], { key: "Escape" });
    expect(queryByRole("radiogroup")).toBeNull();
    fireEvent.click(botao);
    fireEvent.mouseDown(document.body);
    expect(queryByRole("radiogroup")).toBeNull();
  });
  it("aberto: um item por estilo, na ordem, o ativo marcado e só ele na tabulação", () => {
    const { getByRole, getAllByRole } = render(<SeletorEstilo valor="aneis" onChange={() => undefined} />);
    fireEvent.click(getByRole("button", { name: "Visão" }));
    expect(getByRole("radiogroup").getAttribute("aria-label")).toBe("Estilo do mapa");
    const r = getAllByRole("radio");
    expect(r.map((x) => x.getAttribute("aria-label"))).toEqual(["Engrenagens", "Circuito", "Bolhas", "Anéis", "Grafo vivo", "Torres isométricas", "Linha do tempo", "Constelação"]);
    expect(r.map((x) => x.getAttribute("aria-checked"))).toEqual(["false", "false", "false", "true", "false", "false", "false", "false"]);
    expect(r.map((x) => x.tabIndex)).toEqual([-1, -1, -1, 0, -1, -1, -1, -1]);
  });
  it("clique escolhe; setas andam e dão a volta", () => {
    const onChange = vi.fn();
    const { getByRole, getAllByRole, rerender } = render(<SeletorEstilo valor="circuito" onChange={onChange} />);
    fireEvent.click(getByRole("button", { name: "Visão" }));
    fireEvent.click(getAllByRole("radio")[3]);
    expect(onChange).toHaveBeenLastCalledWith("aneis");
    rerender(<SeletorEstilo valor="constelacao" onChange={onChange} />);
    fireEvent.click(getByRole("button", { name: "Visão" }));
    fireEvent.keyDown(getAllByRole("radio")[7], { key: "ArrowRight" });
    expect(onChange).toHaveBeenLastCalledWith("engrenagens");
    rerender(<SeletorEstilo valor="engrenagens" onChange={onChange} />);
    fireEvent.keyDown(getAllByRole("radio")[0], { key: "ArrowLeft" });
    expect(onChange).toHaveBeenLastCalledWith("constelacao");
  });
});

describe("useEstiloMapa", () => {
  it("outra aba troca o estilo: esta acompanha", () => {
    const a = renderHook(() => useEstiloMapa("u1"));
    act(() => { window.dispatchEvent(new StorageEvent("storage", { key: chaveEstilo("u1"), newValue: "bolhas" })); });
    expect(a.result.current[0]).toBe("bolhas");
    act(() => { window.dispatchEvent(new StorageEvent("storage", { key: chaveEstilo("u1"), newValue: "xyz" })); });
    expect(a.result.current[0]).toBe("bolhas");
    act(() => { window.dispatchEvent(new StorageEvent("storage", { key: chaveEstilo("outra"), newValue: "aneis" })); });
    expect(a.result.current[0]).toBe("bolhas");
  });
  it("guarda por pessoa e lê de volta", async () => {
    const a = renderHook(() => useEstiloMapa("u1"));
    expect(a.result.current[0]).toBe("engrenagens");
    act(() => a.result.current[1]("grafo"));
    expect(localStorage.getItem(chaveEstilo("u1"))).toBe("grafo");
    const b = renderHook(() => useEstiloMapa("u1"));
    await waitFor(() => expect(b.result.current[0]).toBe("grafo"));
    const c = renderHook(() => useEstiloMapa("u2"));
    await waitFor(() => expect(c.result.current[0]).toBe("engrenagens"));
  });
  it("lixo no armazenamento vira o padrão; sem pessoa usa a chave geral", async () => {
    expect(chaveEstilo(null)).toBe("zaeon.mapa.estilo");
    expect(chaveEstilo("u1")).toBe("zaeon.mapa.estilo:u1");
    localStorage.setItem("zaeon.mapa.estilo", "xyz");
    const h = renderHook(() => useEstiloMapa(null));
    await waitFor(() => expect(h.result.current[0]).toBe("engrenagens"));
  });
});
