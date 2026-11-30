// @vitest-environment jsdom
/** O curso de autor comprado: recolher o módulo e abrir de novo não perde as respostas nem a última correção. */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";

vi.mock("@/components/study/ChatMarkdown", () => ({ default: ({ text }: { text: string }) => <div data-testid="md">{text}</div> }));

import CursoComprado from "./CursoComprado";

const CURSO = {
  slug: "fisica", titulo: "Física", cursoId: "autor:c1", trilha: "física",
  modulos: [
    { id: "m1", titulo: "Módulo 1", estudo: "O átomo.", prova: [{ tipo: "escolha", enunciado: "Quanto é 2+2?", opcoes: ["3", "4"] }, { tipo: "escrita", enunciado: "Diga um átomo." }] },
    { id: "m2", titulo: "Módulo 2", estudo: "A molécula.", prova: [{ tipo: "escrita", enunciado: "Diga uma molécula." }] },
  ],
};

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    if ((init?.method ?? "GET") === "GET" && url === "/api/mercado/cursos/fisica") return { ok: true, status: 200, json: async () => ({ curso: CURSO, aprovados: [] }) } as Response;
    if (init?.method === "POST" && url === "/api/studio/forja/prova") {
      return { ok: true, status: 200, json: async () => ({ resultado: { acertos: 1, total: 2, aprovado: false, porQuestao: [{ i: 0, certa: true }, { i: 1, certa: false }] }, aprovados: [], completou: false }) } as Response;
    }
    return { ok: false, status: 404, json: async () => ({}) } as Response;
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("<CursoComprado />", () => {
  it("responder, recolher o módulo e abrir de novo: as respostas e a última correção continuam", async () => {
    render(<CursoComprado slug="fisica" onFechar={() => {}} />);
    await screen.findByText(/Quanto é 2\+2\?/);
    fireEvent.click(screen.getByLabelText("4"));
    fireEvent.click(screen.getByRole("button", { name: "Enviar a prova" }));
    expect(await screen.findByText(/1\/2/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Resposta 2"), { target: { value: "hélio" } });
    // recolhe o módulo 1
    fireEvent.click(screen.getByRole("heading", { name: "Módulo 1" }));
    await waitFor(() => expect(screen.queryByText(/Quanto é 2\+2\?/)).toBeNull());
    // abre o 2, escreve lá, volta pro 1
    fireEvent.click(screen.getByRole("heading", { name: "Módulo 2" }));
    fireEvent.change(await screen.findByLabelText("Resposta 1"), { target: { value: "água" } });
    fireEvent.click(screen.getByRole("heading", { name: "Módulo 1" }));
    await screen.findByText(/Quanto é 2\+2\?/);
    expect((screen.getByLabelText("4") as HTMLInputElement).checked).toBe(true);
    expect((screen.getByLabelText("Resposta 2") as HTMLInputElement).value).toBe("hélio");
    expect(screen.getByText(/1\/2/)).toBeTruthy();
    // e o 2 também guardou o dele
    fireEvent.click(screen.getByRole("heading", { name: "Módulo 2" }));
    expect(((await screen.findByLabelText("Resposta 1")) as HTMLInputElement).value).toBe("água");
  });
});
