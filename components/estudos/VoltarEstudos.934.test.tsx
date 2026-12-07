// @vitest-environment jsdom
/** #934: no board e no fórum o "←" volta aos ESTUDOS (a lista nova) quando a Sala nova está ligada; sem ela, ao blueprint */
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";

const m = vi.hoisted(() => ({ cards: [] as any[], papel: "dono", forum: true, mudar: vi.fn() }));
vi.mock("next-auth/react", () => ({ useSession: () => ({ data: { user: { id: "eu", name: "Don" } } }) }));
vi.mock("./BlueprintEstudo", () => ({ default: () => null }));
vi.mock("./ConvitesBoard", () => ({ default: () => <button className="board-tool">Compartilhar</button> }));
vi.mock("./useFalaNoBoard", () => ({ useFalaNoBoard: () => ({ aoVivo: false, falas: [], baloes: {}, voz: { naVoz: [], mic: [] }, euNaVoz: false, meuMic: false, audios: {}, falar: vi.fn(), entrarAudio: vi.fn(), sairAudio: vi.fn(), alternarMic: vi.fn(), recarregarHistorico: vi.fn() }) }));
vi.mock("./useBoardEstudos", () => ({
  useBoardEstudos: () => ({
    board: { id: "b1", titulo: "Meus estudos", cards: m.cards, papel: m.papel, rev: 1, donoId: "eu" }, forum: m.forum,
    compartilhados: [], presentes: [], cursores: {}, gerando: {}, progresso: {}, mudar: m.mudar, gerar: vi.fn(), conversar: vi.fn(),
    moverCursor: vi.fn(), abrir: vi.fn(), convidar: vi.fn(), ouvir: () => () => {}, receber: vi.fn(), tentarSalvar: vi.fn(),
  }),
}));
import BoardEstudos from "./BoardEstudos";

const estudo = (id: string) => ({ id, tipo: "estudo", x: 600, y: 100, w: 380, titulo: `Estudo ${id}`, num: 1 });

beforeEach(() => {
  m.papel = "dono"; m.forum = true; localStorage.clear();
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ contagem: {} }))));
});
afterEach(() => { cleanup(); m.mudar.mockClear(); m.cards = []; vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("#934 · o ← volta aos estudos", () => {
  it("fórum: \"← Estudos\" na barra de cima, e ele volta", () => {
    m.cards = [estudo("e1")];
    const voltar = vi.fn();
    const { container } = render(<BoardEstudos onVoltar={voltar} rotuloVoltar="Estudos" />);
    const barra = container.querySelector("[data-forum] > div") as HTMLElement;
    const botao = within(barra).getByRole("button", { name: "Voltar aos estudos" });
    expect(botao.textContent).toContain("Estudos");
    expect(within(barra).queryByRole("button", { name: "Voltar ao blueprint" })).toBeNull();
    fireEvent.click(botao);
    expect(voltar).toHaveBeenCalledTimes(1);
  });

  it("board: \"← Estudos\" na barra de cima, e ele volta", () => {
    localStorage.setItem("forum-visao:b1", "board");
    m.cards = [estudo("e1")];
    const voltar = vi.fn();
    render(<BoardEstudos onVoltar={voltar} rotuloVoltar="Estudos" />);
    fireEvent.click(screen.getByRole("button", { name: "Voltar aos estudos" }));
    expect(voltar).toHaveBeenCalledTimes(1);
  });

  it("sem o rótulo (a Sala de antes): continua \"← Blueprint\"", () => {
    m.cards = [estudo("e1")];
    render(<BoardEstudos onVoltar={() => {}} />);
    expect(screen.getByRole("button", { name: "Voltar ao blueprint" }).textContent).toContain("Blueprint");
  });
});
