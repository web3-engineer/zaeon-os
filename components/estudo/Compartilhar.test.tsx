// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import Compartilhar from "./Compartilhar";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const ok = (b: unknown, status = 200) => ({ ok: status < 400, status, json: async () => b }) as Response;

function servidor() {
  const chamadas: { url: string; metodo: string; corpo?: any }[] = [];
  let membros = [{ userId: "p2", nome: "Bia Souza", papel: "leitor" }];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (u: any, init?: any) => {
    const metodo = init?.method ?? "GET", url = String(u);
    chamadas.push({ url, metodo, corpo: init?.body ? JSON.parse(init.body) : undefined });
    if (metodo === "GET" && url.endsWith("?membros=1")) return ok({ membros });
    if (metodo === "GET") return ok({ pessoas: [{ id: "p1", name: "Ana Lima", course: "Medicina" }] });
    if (metodo === "DELETE") { membros = []; return ok({ ok: true }); }
    return ok({ ok: true });
  });
  return chamadas;
}

describe("Compartilhar", () => {
  it("lista quem já está, busca pelo nome e convida como editor ou leitor", async () => {
    const chamadas = servidor();
    render(<Compartilhar estudoId="e1" onFechar={() => {}} />);
    expect(await screen.findByText("Bia Souza")).toBeTruthy();
    fireEvent.change(screen.getByRole("searchbox", { name: "Buscar pessoa pelo nome" }), { target: { value: "ana" } });
    expect(await screen.findByText("Ana Lima")).toBeTruthy();
    expect(chamadas.some((c) => c.url === "/api/estudo/e1/pessoas?q=ana")).toBe(true);
    fireEvent.change(screen.getByRole("combobox", { name: "Papel de Ana Lima" }), { target: { value: "leitor" } });
    fireEvent.click(screen.getByRole("button", { name: "Convidar Ana Lima" }));
    await waitFor(() => expect(chamadas.find((c) => c.metodo === "POST")?.corpo).toEqual({ userId: "p1", papel: "leitor" }));
    expect(await screen.findByText("Convite enviado")).toBeTruthy();
  });

  it("remove um membro", async () => {
    const chamadas = servidor();
    render(<Compartilhar estudoId="e1" onFechar={() => {}} />);
    fireEvent.click(await screen.findByRole("button", { name: "Remover Bia Souza" }));
    await waitFor(() => expect(chamadas.find((c) => c.metodo === "DELETE")?.url).toBe("/api/estudo/e1/pessoas?userId=p2"));
    await waitFor(() => expect(screen.queryByText("Bia Souza")).toBeNull());
  });
});
