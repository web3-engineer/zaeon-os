// @vitest-environment jsdom
// #909 itens 10 e 11: "Abrir board compartilhado" acompanha a skin (cartolina/barbie) e não cobre o −/+ do zoom no celular
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";

vi.mock("next-auth/react", () => ({ useSession: () => ({ data: { user: { id: "u1", course: "engenharia" } } }) }));
vi.mock("next/dynamic", () => ({ default: () => () => <div data-testid="dynamic-stub" /> }));
vi.mock("@/lib/blueprint/tipos", () => ({ blueprintUiOn: () => true }));
vi.mock("@/lib/rea-blueprint/tipos", () => ({ reaBlueprintUiOn: () => false }));
vi.mock("@/components/estudo/useEstudoFlag", () => ({ useEstudoFlag: () => false }));
vi.mock("@/components/agents/avatar/RostoDaAba", () => ({ default: ({ children }: { children?: React.ReactNode }) => <>{children}</> }));
vi.mock("./omega/OmegaScholarContext", () => ({ OmegaScholarProvider: ({ children }: { children?: React.ReactNode }) => <>{children}</> }));
vi.mock("./omega/OmegaScholarWorkspace", () => ({ default: () => null }));
vi.mock("./omega/StudyRoomSuggestionDock", () => ({ default: () => null }));

import StudyRoomContent from "./StudyRoomContent";
import { EVT_SKIN_SALA, PAPEL, ROSA, estiloBotaoFlutuante } from "@/components/blueprint/skin";

afterEach(() => { cleanup(); localStorage.clear(); window.history.replaceState({}, "", "/"); });

describe("#909 itens 10 e 11 · botão Abrir board compartilhado", () => {
  it("item 10: acompanha as skins cartolina e barbie (sem ficar azul-marinho) e reage à troca ao vivo", async () => {
    window.history.replaceState({}, "", "/?estudo=feed");
    localStorage.setItem("zaeon:sala-estudos:skin", "cartolina");
    render(<StudyRoomContent abasNaSidebar />);

    const btn = await screen.findByRole("button", { name: "Abrir board compartilhado" });
    expect(btn.className).not.toContain("bg-[#05162a]");
    expect(btn.style.background).toBe("rgba(250, 244, 230, 0.97)");
    expect(btn.style.color).toBe("rgb(58, 47, 30)"); // PAPEL.tinta (#3a2f1e)

    // ao trocar para barbie na Sala, o botão acompanha na hora
    act(() => {
      localStorage.setItem("zaeon:sala-estudos:skin", "barbie");
      window.dispatchEvent(new CustomEvent(EVT_SKIN_SALA, { detail: "barbie" }));
    });
    expect(btn.style.background).toBe("rgba(255, 255, 255, 0.88)");
    expect(btn.style.color).toBe("rgb(91, 18, 64)"); // ROSA.tinta (#5b1240)
    expect(estiloBotaoFlutuante("cartolina").color).toBe(PAPEL.tinta);
    expect(estiloBotaoFlutuante("barbie").color).toBe(ROSA.tinta);
  });

  it("item 11: no celular sai do meio do rodapé e vai para cima da barra de zoom à esquerda (não cobre − e +)", async () => {
    window.history.replaceState({}, "", "/?estudo=feed");
    render(<StudyRoomContent abasNaSidebar />);
    const btn = await screen.findByRole("button", { name: "Abrir board compartilhado" });
    expect(btn.className).toContain("max-md:bottom-[68px]");
    expect(btn.className).toContain("max-md:left-3");
    expect(btn.className).toContain("max-md:translate-x-0");
  });
});
