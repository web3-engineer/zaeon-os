// @vitest-environment jsdom
/** A aba "Sala de Estudos" (feed): flag ESTUDO_ARTEFATO desligada = a Sala de hoje (SalaBlueprint); ligada = a nova. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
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
vi.mock("@/components/estudo/SalaEstudos", () => ({ default: ({ antigos }: any) => <div data-testid="sala-estudos">{antigos}</div> }));
vi.mock("@/components/estudos/BoardEstudos", () => ({ default: () => <div data-testid="board" /> }));
vi.mock("@/components/study/MeusEstudosFeed", () => ({ default: () => null }));
vi.mock("@/components/estudos/VitrineEstudos", () => ({ default: () => null }));

import StudyRoomContent from "./StudyRoomContent";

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

  it("flag ligada: a Sala nova, com a de hoje guardada pra Estudos antigos", async () => {
    flag.v = true;
    render(<StudyRoomContent abasNaSidebar />);
    const nova = await screen.findByTestId("sala-estudos");
    // o que ela recebe pra "Estudos antigos" é a sala de hoje, com o "Abrir board compartilhado"
    expect(await within(nova).findByTestId("sala-blueprint")).toBeTruthy();
    expect(within(nova).getByRole("button", { name: "Abrir board compartilhado" })).toBeTruthy();
  });

  it("flag ainda carregando: nem a nova nem a de hoje (nada pisca), só o carregando", async () => {
    flag.v = null;
    render(<StudyRoomContent abasNaSidebar />);
    expect(await screen.findByRole("status", { name: "Abrindo a Sala de Estudos" })).toBeTruthy();
    expect(screen.queryByTestId("sala-estudos")).toBeNull();
    expect(screen.queryByTestId("sala-blueprint")).toBeNull();
  });
});
