// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import SalaColetiva from "./SalaColetiva";
import ListaColetivos from "./ListaColetivos";
import { apiPrevia, SALA_EXEMPLO, VIVO_PREVIA } from "./previa";
import type { SalaDTO } from "@/lib/coletivo/server";

vi.mock("@/components/study/ChatMarkdown", () => ({ default: ({ text }: { text: string }) => <div>{text}</div> }));
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const montar = (sala: SalaDTO = SALA_EXEMPLO, api = apiPrevia) =>
  render(<SalaColetiva sala={sala} api={api} vivo={VIVO_PREVIA} onMudou={() => undefined} conversaTurma={<p>turma</p>} chat={(f) => <p>chat de {f.title}</p>} />);

describe("SalaColetiva", () => {
  it("mostra só o começo: os temas abertos e quantos estão à frente", () => {
    montar();
    const temas = screen.getByRole("navigation", { name: "Temas" });
    expect(temas.textContent).toContain("Funções");
    expect(temas.textContent).toContain("Limites");
    expect(screen.getByText(/\+4 temas à frente/)).toBeTruthy();
  });

  it("abre no primeiro tema ainda não aprovado, com o botão do teste (pronto pro teste)", () => {
    montar();
    expect(screen.getByText("chat de Limites")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Fazer o teste deste tema" })).toBeTruthy();
  });

  it("sem domínio suficiente, nada de botão de teste", () => {
    const sala = { ...SALA_EXEMPLO, tarefas: [], eu: { ...SALA_EXEMPLO.eu, temas: [{ ...SALA_EXEMPLO.eu.temas[1], status: "liberado" as const, mastery: 0.3 }] } };
    montar(sala);
    expect(screen.queryByRole("button", { name: "Fazer o teste deste tema" })).toBeNull();
  });

  it("o teste abre no board com a pergunta da vez", async () => {
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Fazer o teste deste tema" }));
    expect(await screen.findByText(/por que o limite pode existir/)).toBeTruthy();
    expect(screen.getByRole("textbox", { name: "Sua resposta" })).toBeTruthy();
  });

  it("o quadro do tema: blocos em grade, resposta do exercício escondida, links de BUSCA e a nota da turma", async () => {
    montar();
    fireEvent.click(screen.getByRole("tab", { name: "Quadro do tema" }));
    expect(await screen.findByText("O que é um limite")).toBeTruthy();
    expect(screen.getByText("Ver a resposta")).toBeTruthy();
    const link = screen.getByRole("link", { name: /Vídeos:/ }) as HTMLAnchorElement;
    expect(link.href).toMatch(/^https:\/\/www\.youtube\.com\/results\?search_query=/);
    expect(screen.getByText(/Isso cai na prova/)).toBeTruthy();
  });

  it("a turma: o teste coletivo pendente aparece pra quem participa", () => {
    montar();
    expect(screen.getByRole("region", { name: "Tarefas coletivas" }).textContent).toContain("Escreva \"pronto\"");
  });
});

describe("ListaColetivos", () => {
  const cores = { tinta: "#000", suave: "#666", destaque: "#00f", erro: "#f00" };
  it("flag desligada: não mostra nada", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ ligado: false })));
    const { container } = render(<ListaColetivos cores={cores} />);
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalled());
    expect(container.textContent).toBe("");
  });
  it("flag ligada: as minhas salas e o botão de criar", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (u: any) =>
      new Response(JSON.stringify(String(u).includes("flag") ? { ligado: true } : { salas: [{ id: "s1", titulo: "Cálculo", topico: "Cálculo", souDono: true, pessoas: 2 }] })));
    render(<ListaColetivos cores={cores} />);
    expect(await screen.findByText("Cálculo")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Novo estudo coletivo/ })).toBeTruthy();
  });
});
