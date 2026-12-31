// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor, within } from "@testing-library/react";
import Compartilhar, { REMOVER_MS } from "./Compartilhar";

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
    if (url === "/api/estudo/e1/chamada") return ok({ url: `/chamada/e1?convite=${init?.body && JSON.parse(init.body).trocar ? "novo" : "t1"}` });
    return ok({ ok: true });
  });
  return chamadas;
}

describe("Compartilhar", () => {
  it("#919: o papel é escolhido em dois botões, Leitor | Editor, com Leitor marcado e sem lista do navegador", async () => {
    const chamadas = servidor();
    render(<Compartilhar estudoId="e1" onFechar={() => {}} />);
    fireEvent.change(screen.getByRole("searchbox", { name: "Buscar pessoa pelo nome" }), { target: { value: "ana" } });
    const grupo = await screen.findByRole("group", { name: "Papel de Ana Lima" });
    expect(screen.queryByRole("combobox")).toBeNull();
    const leitor = within(grupo).getByRole("button", { name: "Leitor" }), editor = within(grupo).getByRole("button", { name: "Editor" });
    expect(leitor.getAttribute("aria-pressed")).toBe("true");
    expect(editor.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(editor);
    expect(editor.getAttribute("aria-pressed")).toBe("true");
    expect(leitor.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(leitor);
    fireEvent.click(screen.getByRole("button", { name: "Convidar Ana Lima" }));
    await waitFor(() => expect(chamadas.find((c) => c.metodo === "POST")?.corpo).toEqual({ userId: "p1", papel: "leitor" }));
    // depois de enviado, os botões somem (fica "Convite enviado")
    expect(await screen.findByText("Convite enviado")).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Papel de Ana Lima" })).toBeNull();
  });

  it("lista quem já está, busca pelo nome e convida como editor ou leitor", async () => {
    const chamadas = servidor();
    render(<Compartilhar estudoId="e1" onFechar={() => {}} />);
    expect(await screen.findByText("Bia Souza")).toBeTruthy();
    fireEvent.change(screen.getByRole("searchbox", { name: "Buscar pessoa pelo nome" }), { target: { value: "ana" } });
    expect(await screen.findByText("Ana Lima")).toBeTruthy();
    expect(chamadas.some((c) => c.url === "/api/estudo/e1/pessoas?q=ana")).toBe(true);
    fireEvent.click(within(screen.getByRole("group", { name: "Papel de Ana Lima" })).getByRole("button", { name: "Editor" }));
    fireEvent.click(screen.getByRole("button", { name: "Convidar Ana Lima" }));
    await waitFor(() => expect(chamadas.find((c) => c.metodo === "POST")?.corpo).toEqual({ userId: "p1", papel: "editor" }));
    expect(await screen.findByText("Convite enviado")).toBeTruthy();
  });

  it("remove um membro: sai da lista na hora e o DELETE vai depois do Desfazer (#896)", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const chamadas = servidor();
      render(<Compartilhar estudoId="e1" onFechar={() => {}} />);
      fireEvent.click(await screen.findByRole("button", { name: "Remover Bia Souza" }));
      expect(screen.getByText("Bia Souza saiu do estudo")).toBeTruthy();
      expect(chamadas.some((c) => c.metodo === "DELETE")).toBe(false);
      vi.advanceTimersByTime(REMOVER_MS);
      await waitFor(() => expect(chamadas.find((c) => c.metodo === "DELETE")?.url).toBe("/api/estudo/e1/pessoas?userId=p2"));
      expect(screen.queryByText("Bia Souza saiu do estudo")).toBeNull();
    } finally { vi.useRealTimers(); }
  });

  it("Desfazer devolve a pessoa e não remove ninguém (#896)", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const chamadas = servidor();
      render(<Compartilhar estudoId="e1" onFechar={() => {}} />);
      fireEvent.click(await screen.findByRole("button", { name: "Remover Bia Souza" }));
      fireEvent.click(screen.getByRole("button", { name: "Desfazer" }));
      expect(screen.getByRole("button", { name: "Remover Bia Souza" })).toBeTruthy();
      vi.advanceTimersByTime(REMOVER_MS * 2);
      expect(chamadas.some((c) => c.metodo === "DELETE")).toBe(false);
    } finally { vi.useRealTimers(); }
  });

  it("fechar a janela com uma remoção esperando confirma a remoção (#896)", async () => {
    const chamadas = servidor();
    const { unmount } = render(<Compartilhar estudoId="e1" onFechar={() => {}} />);
    fireEvent.click(await screen.findByRole("button", { name: "Remover Bia Souza" }));
    unmount();
    await waitFor(() => expect(chamadas.find((c) => c.metodo === "DELETE")?.url).toBe("/api/estudo/e1/pessoas?userId=p2"));
  });

  it("convite sem escolher o papel vai como leitor, e a pessoa aparece com as iniciais (#896)", async () => {
    const chamadas = servidor();
    render(<Compartilhar estudoId="e1" onFechar={() => {}} />);
    fireEvent.change(screen.getByRole("searchbox", { name: "Buscar pessoa pelo nome" }), { target: { value: "ana" } });
    expect(await screen.findByText("Ana Lima")).toBeTruthy();
    expect(screen.getByText("AL")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Convidar Ana Lima" }));
    await waitFor(() => expect(chamadas.find((c) => c.metodo === "POST")?.corpo).toEqual({ userId: "p1", papel: "leitor" }));
  });
});

describe("#930: a busca não pisca", () => {
  it("enquanto a resposta não chega, diz Buscando…; Ninguém com esse nome só depois", async () => {
    let soltar: (r: Response) => void = () => {};
    vi.spyOn(globalThis, "fetch").mockImplementation(async (u: any) => {
      if (String(u).endsWith("?membros=1")) return ok({ membros: [] });
      return new Promise<Response>((r) => { soltar = r; });
    });
    render(<Compartilhar estudoId="e1" onFechar={() => {}} />);
    fireEvent.change(screen.getByRole("searchbox", { name: "Buscar pessoa pelo nome" }), { target: { value: "zé" } });
    expect(screen.getByText("Buscando…")).toBeTruthy();
    expect(screen.queryByText("Ninguém com esse nome ainda.")).toBeNull();
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalledWith(expect.stringContaining("?q="), expect.anything()));
    soltar(ok({ pessoas: [] }));
    expect(await screen.findByText("Ninguém com esse nome ainda.")).toBeTruthy();
  });
  it("chamar por link: só pede o link no clique; mostra, e 'Trocar o link' pede um novo avisando que os antigos pararam", async () => {
    const chamadas = servidor();
    render(<Compartilhar estudoId="e1" onFechar={() => {}} />);
    await screen.findByText("Bia Souza");
    expect(chamadas.some((c) => c.url.endsWith("/chamada"))).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Criar link de convite" }));
    const campo = (await screen.findByLabelText("Link de convite")) as HTMLInputElement;
    expect(campo.value).toBe(`${window.location.origin}/chamada/e1?convite=t1`);
    fireEvent.click(screen.getByRole("button", { name: "Trocar o link" }));
    await waitFor(() => expect(campo.value).toBe(`${window.location.origin}/chamada/e1?convite=novo`));
    expect(screen.getByText("Link novo criado. Os links antigos pararam de valer.")).toBeTruthy();
    expect(chamadas.filter((c) => c.url.endsWith("/chamada")).map((c) => c.corpo)).toEqual([{}, { trocar: true }]);
  });
});
