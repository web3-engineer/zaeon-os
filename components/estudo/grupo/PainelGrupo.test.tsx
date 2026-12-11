// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import PainelGrupo, { PainelGrupoAberto } from "./PainelGrupo";
import { BIA_EXEMPLO, EU_EXEMPLO, PLACAR_EXEMPLO, TAREFAS_EXEMPLO } from "./exemplo";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const painel = (papel: "dono" | "editor" | "leitor", onAcao = vi.fn(async () => null as string | null), tarefas = TAREFAS_EXEMPLO, eu = EU_EXEMPLO) =>
  render(<PainelGrupo tarefas={tarefas} placar={PLACAR_EXEMPLO} papel={papel} eu={eu} onAcao={onAcao} />);

describe("PainelGrupo", () => {
  it("mostra o placar, os grupos de tarefas e a recusa do Fiscal", () => {
    painel("editor");
    expect(screen.getByRole("heading", { name: "Placar" })).toBeTruthy();
    expect(screen.getByText("10 pts")).toBeTruthy();
    expect(screen.getByRole("region", { name: "Para pegar" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Provadas" })).toBeTruthy();
    expect(screen.getByText(/O log mostra só 3 sensores/)).toBeTruthy();
    expect(screen.getByText(/Você · Refazer/)).toBeTruthy();
  });
  it("leitor não vê nenhum botão de ação (só Largar, se ainda segura uma tarefa de antes)", () => {
    painel("leitor", undefined, TAREFAS_EXEMPLO, "f".repeat(24));
    for (const nome of ["Pegar", "Entregar", "Largar", "Aprovar", "Recusar"]) expect(screen.queryByRole("button", { name: new RegExp(nome) })).toBeNull();
  });
  it("Aprovar/Recusar só pro dono, só no que o Fiscal mandou pra ele (aguardando), nunca na própria entrega", () => {
    painel("editor");
    expect(screen.queryByRole("button", { name: /Aprovar/ })).toBeNull();
    cleanup();
    painel("dono");
    expect(screen.getAllByRole("button", { name: /Aprovar/ })).toHaveLength(1); // só a aguardando; a entregue está com o Fiscal
    cleanup();
    painel("dono", undefined, TAREFAS_EXEMPLO.map((t) => (t.estado === "aguardando" ? { ...t, donoId: EU_EXEMPLO } : t)));
    expect(screen.queryByRole("button", { name: /Aprovar/ })).toBeNull();
  });
  it("pegar manda a ação; o erro do servidor aparece no aviso", async () => {
    const onAcao = vi.fn(async () => "Alguém pegou esta tarefa antes.");
    painel("editor", onAcao);
    fireEvent.click(screen.getAllByRole("button", { name: "Pegar" })[0]);
    expect(onAcao).toHaveBeenCalledWith({ acao: "pegar", tarefaId: TAREFAS_EXEMPLO[0].id });
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("Alguém pegou"));
  });
  it("entregar: abre o formulário, manda links e texto, fecha se deu certo", async () => {
    const onAcao = vi.fn(async () => null);
    painel("editor", onAcao);
    const card = screen.getByText("Calibrar os sensores de linha").closest("li")!; // a minha que está pega (a Entrega final também tem Entregar)
    fireEvent.click(within(card).getByRole("button", { name: "Entregar" }));
    fireEvent.change(screen.getByLabelText("Link 1 da prova"), { target: { value: " https://pastebin.com/log " } });
    fireEvent.change(screen.getByLabelText("O que você fez"), { target: { value: "os 5 sensores" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar pro Fiscal" }));
    await waitFor(() => expect(onAcao).toHaveBeenCalledWith({ acao: "entregar", tarefaId: TAREFAS_EXEMPLO[1].id, prova: { links: ["https://pastebin.com/log"], texto: "os 5 sensores" } }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Enviar pro Fiscal" })).toBeNull());
  });
  it("com 2 tarefas em andamento, Pegar fica desligado", () => {
    const duas = TAREFAS_EXEMPLO.map((t) => (t.indice === 2 ? { ...t, donoId: EU_EXEMPLO } : t));
    painel("editor", undefined, duas);
    expect((screen.getAllByRole("button", { name: "Pegar" })[0] as HTMLButtonElement).disabled).toBe(true);
  });
  it("Recusar pede o motivo antes de mandar", async () => {
    const onAcao = vi.fn(async () => null);
    painel("dono", onAcao);
    fireEvent.click(screen.getAllByRole("button", { name: /Recusar/ })[0]);
    const recusar = within(screen.getByLabelText("Motivo da recusa").parentElement!).getByRole("button", { name: "Recusar" }) as HTMLButtonElement;
    expect(recusar.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Motivo da recusa"), { target: { value: "Falta o teste de bancada" } });
    fireEvent.click(recusar);
    await waitFor(() => expect(onAcao).toHaveBeenCalledWith(expect.objectContaining({ acao: "julgar", decisao: "recusada", motivo: "Falta o teste de bancada" })));
  });
});

describe("PainelGrupoAberto", () => {
  it("lê tarefas e placar do servidor e manda a ação por POST", async () => {
    const chamadas: { url: string; metodo: string; corpo?: any }[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (u: any, init?: any) => {
      chamadas.push({ url: String(u), metodo: init?.method ?? "GET", corpo: init?.body ? JSON.parse(init.body) : undefined });
      if (String(u).endsWith("/tarefas") && !init?.method) return new Response(JSON.stringify({ tarefas: TAREFAS_EXEMPLO, papel: "editor", eu: EU_EXEMPLO, concluidoEm: null }));
      if (String(u).endsWith("/score")) return new Response(JSON.stringify({ placar: PLACAR_EXEMPLO, concluidoEm: null }));
      return new Response(JSON.stringify({ error: "Você já tem 2 tarefas em andamento: entregue ou largue uma antes." }), { status: 409 });
    });
    render(<PainelGrupoAberto estudoId="e1" />);
    await screen.findByRole("heading", { name: "Projeto do grupo" });
    expect(screen.getByText("Bia")).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "Pegar" })[0]);
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("2 tarefas"));
    expect(chamadas.find((c) => c.metodo === "POST")).toMatchObject({ url: "/api/estudo/e1/tarefas", corpo: { acao: "pegar" } });
    expect(BIA_EXEMPLO).toBeTruthy();
  });
});
