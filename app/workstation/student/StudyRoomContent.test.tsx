// @vitest-environment jsdom
/** A aba "Sala de Estudos" (feed): flag ESTUDO_ARTEFATO desligada = a Sala de hoje (SalaBlueprint); ligada = a nova. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Suspense, lazy, type ComponentType } from "react";

const flag = vi.hoisted(() => ({ v: false as boolean | null }));
vi.mock("@/components/estudo/useEstudoFlag", () => ({ useEstudoFlag: () => flag.v }));
// o next/dynamic de verdade não carrega no jsdom: aqui ele vira um lazy comum (os módulos abaixo são stubs)
vi.mock("next/dynamic", () => ({
  default: (carregar: () => Promise<{ default: ComponentType<any> } | ComponentType<any>>) => {
    const L = lazy(async () => { const m: any = await carregar(); return { default: m.default ?? m }; });
    return (p: any) => <Suspense fallback={null}><L {...p} /></Suspense>;
  },
}));
vi.mock("next-auth/react", () => ({ useSession: () => ({ data: { user: { course: "lounge" } } }) }));
vi.mock("@/components/agents/avatar/RostoDaAba", () => ({ default: ({ children }: any) => <>{children}</> }));
vi.mock("./omega/OmegaScholarContext", () => ({ OmegaScholarProvider: ({ children }: any) => <>{children}</> }));
vi.mock("./omega/OmegaScholarWorkspace", () => ({ default: () => null }));
vi.mock("./omega/StudyRoomSuggestionDock", () => ({ default: () => null }));
vi.mock("@/components/study/StudyCoworkChat", () => ({ default: () => <div data-testid="chat" /> }));
vi.mock("@/components/blueprint/SalaBlueprint", () => ({ default: () => <div data-testid="sala-blueprint" /> }));
vi.mock("@/components/estudo/SalaEstudos", () => ({ default: (p: any) => <div data-testid="sala-estudos" data-props={Object.keys(p).join(",")} /> }));
vi.mock("@/components/estudos/BoardEstudos", () => ({ default: (p: any) => (
  <div data-testid="board" data-id={p.boardInicialId ?? "meu"} data-convite={p.convite ?? ""}><button type="button" onClick={p.onVoltar}>{`← ${p.rotuloVoltar}`}</button></div>
) }));
vi.mock("@/components/study/MeusEstudosFeed", () => ({ default: () => null }));
vi.mock("@/components/estudos/VitrineEstudos", () => ({ default: () => null }));

import StudyRoomContent from "./StudyRoomContent";
import { abrirBoard, abrirEstudo, consumirEstudoPedido } from "@/lib/chat/conversasNav";

beforeEach(() => {
  process.env.NEXT_PUBLIC_BLUEPRINT_PRATICO = "1";
  localStorage.clear();
  window.history.replaceState(null, "", "/?estudo=feed");
});
afterEach(() => { cleanup(); delete process.env.NEXT_PUBLIC_BLUEPRINT_PRATICO; window.history.replaceState(null, "", "/"); });

describe("StudyRoomContent — a aba Sala de Estudos", () => {
  it("flag desligada: a Sala de hoje (SalaBlueprint), como antes", async () => {
    flag.v = false;
    render(<StudyRoomContent abasNaSidebar />);
    expect(await screen.findByTestId("sala-blueprint")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Abrir board compartilhado" })).toBeTruthy();
    expect(screen.queryByTestId("sala-estudos")).toBeNull();
  });

  it("flag ligada: a Sala nova, sem a de hoje (#934: Estudos antigos saiu)", async () => {
    flag.v = true;
    render(<StudyRoomContent abasNaSidebar />);
    const nova = await screen.findByTestId("sala-estudos");
    expect(nova.dataset.props).toBe("");
    expect(screen.queryByTestId("sala-blueprint")).toBeNull();
    expect(screen.queryByRole("button", { name: "Abrir board compartilhado" })).toBeNull();
  });

  it("#947: o link de convite abre o board com o código (quem tira o código do endereço é o board, depois de abrir)", async () => {
    flag.v = true;
    window.history.replaceState(null, "", "/research-lab?tab=sala-de-estudos&board=abcdefabcdefabcdefabcdef&convite=tok123");
    render(<StudyRoomContent abasNaSidebar />);
    const board = await screen.findByTestId("board");
    expect(board.dataset.id).toBe("abcdefabcdefabcdefabcdef");
    expect(board.dataset.convite).toBe("tok123");
    // ainda não: se abrir o board falhar, um F5 tenta de novo com o código (e o StrictMode, que roda o efeito 2×, lê o mesmo)
    expect(window.location.search).toContain("convite=tok123");
  });

  it("#934: o board pedido por Em grupo abre aqui, com o ← Estudos que volta à lista; outro board troca", async () => {
    flag.v = true;
    render(<StudyRoomContent abasNaSidebar />);
    await screen.findByTestId("sala-estudos");
    act(() => abrirBoard("b2"));
    expect((await screen.findByTestId("board")).dataset.id).toBe("b2");
    act(() => abrirBoard(null));
    expect((await screen.findByTestId("board")).dataset.id).toBe("meu");
    fireEvent.click(screen.getByRole("button", { name: "← Estudos" }));
    expect(await screen.findByTestId("sala-estudos")).toBeTruthy();
    expect(screen.queryByTestId("board")).toBeNull();
  });

  it("#934: o board pedido antes da Sala montar abre quando ela monta", async () => {
    flag.v = true;
    abrirBoard("b7");
    render(<StudyRoomContent abasNaSidebar />);
    expect((await screen.findByTestId("board")).dataset.id).toBe("b7");
  });

  it("#934: com o board aberto, pedir um estudo (sidebar, cartão do chat) sai do board pra Sala", async () => {
    flag.v = true;
    render(<StudyRoomContent abasNaSidebar />);
    await screen.findByTestId("sala-estudos");
    act(() => abrirBoard("b2"));
    await screen.findByTestId("board");
    act(() => abrirEstudo("e1"));
    expect(await screen.findByTestId("sala-estudos")).toBeTruthy();
    expect(screen.queryByTestId("board")).toBeNull();
    consumirEstudoPedido();
  });

  it("flag desligada: o board continua voltando ao blueprint", async () => {
    flag.v = false;
    render(<StudyRoomContent abasNaSidebar />);
    fireEvent.click(await screen.findByRole("button", { name: "Abrir board compartilhado" }));
    expect(await screen.findByRole("button", { name: "← Blueprint" })).toBeTruthy();
  });

  it("flag ainda carregando: nem a nova nem a de hoje (nada pisca), só o carregando", async () => {
    flag.v = null;
    render(<StudyRoomContent abasNaSidebar />);
    expect(await screen.findByRole("status", { name: "Abrindo a Sala de Estudos" })).toBeTruthy();
    expect(screen.queryByTestId("sala-estudos")).toBeNull();
    expect(screen.queryByTestId("sala-blueprint")).toBeNull();
  });
});
