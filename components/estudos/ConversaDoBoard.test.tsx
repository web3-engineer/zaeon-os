// @vitest-environment jsdom
/** falar no board compartilhado: a barra da conversa, o histórico, o áudio e o hook (sem Pusher) */
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import ConversaDoBoard, { BalaoDeFala } from "./ConversaDoBoard";
import { juntarFalas, useFalaNoBoard, type FalaNoBoard } from "./useFalaNoBoard";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const base: FalaNoBoard = {
  aoVivo: true, falas: [], erroHistorico: false, recarregarHistorico: vi.fn(), soOuvindo: false, baloes: {}, voz: { naVoz: [], mic: [] }, euNaVoz: false, meuMic: false, entrandoNoAudio: false, erroVoz: null, audios: {},
  falar: vi.fn(async () => true), entrarAudio: vi.fn(async () => undefined), sairAudio: vi.fn(), alternarMic: vi.fn(async () => undefined),
};

describe("ConversaDoBoard", () => {
  it("falar manda o texto e limpa o campo", async () => {
    const falar = vi.fn(async () => true);
    render(<ConversaDoBoard fala={{ ...base, falar }} euId="u1" />);
    fireEvent.change(screen.getByRole("textbox", { name: "Falar com quem está no board" }), { target: { value: "oi Giulia" } });
    fireEvent.click(screen.getByRole("button", { name: "Falar" }));
    await waitFor(() => expect(falar).toHaveBeenCalledWith("oi Giulia"));
    expect((screen.getByRole("textbox", { name: "Falar com quem está no board" }) as HTMLInputElement).value).toBe("");
  });
  it("#947 PR 2: tocar em 'Conversa' já mostra as mensagens, com um × só (que recolhe tudo)", () => {
    const falas = [{ id: "1", userId: "u2", nome: "Giulia", texto: "vamos pro card 3", em: "2026-12-05T10:00:00Z" }];
    render(<ConversaDoBoard fala={{ ...base, falas }} euId="u1" />);
    expect(screen.queryByText("vamos pro card 3")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Abrir a conversa do board/ }));
    expect(screen.getByText("vamos pro card 3")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /^(Fechar|Recolher) a conversa$/ })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Fechar a conversa" }));
    expect(screen.getByRole("button", { name: /Abrir a conversa do board/ })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Conversa do board" }).className).toMatch(/(^| )hidden( |$)/);
  });
  it("#947 PR 2: escondendo as mensagens pelo 💬, o × da barra volta para recolher", () => {
    render(<ConversaDoBoard fala={base} euId="u1" />);
    fireEvent.click(screen.getByRole("button", { name: /Abrir a conversa do board/ }));
    fireEvent.click(screen.getByRole("button", { name: "Esconder a conversa" }));
    fireEvent.click(screen.getByRole("button", { name: "Recolher a conversa" }));
    expect(screen.getByRole("button", { name: /Abrir a conversa do board/ })).toBeTruthy();
  });
  it("o histórico abre com quem falou (eu = Você)", () => {
    const falas = [
      { id: "1", userId: "u2", nome: "Giulia", texto: "vamos pro card 3", em: "2026-12-05T10:00:00Z" },
      { id: "2", userId: "u1", nome: "Ana", texto: "bora", em: "2026-12-05T10:01:00Z" },
    ];
    render(<ConversaDoBoard fala={{ ...base, falas }} euId="u1" />);
    fireEvent.click(screen.getByRole("button", { name: "Ver a conversa" }));
    expect(screen.getByText("vamos pro card 3")).toBeTruthy();
    expect(screen.getByText(/Giulia ·/)).toBeTruthy();
    expect(screen.getByText(/Você ·/)).toBeTruthy();
  });
  it("áudio: entrar; no áudio, abrir o microfone e sair; sem tempo real, nada de áudio", () => {
    const entrarAudio = vi.fn(async () => undefined), alternarMic = vi.fn(async () => undefined), sairAudio = vi.fn();
    const { rerender } = render(<ConversaDoBoard fala={{ ...base, entrarAudio }} euId="u1" />);
    fireEvent.click(screen.getByRole("button", { name: /Entrar no áudio/ }));
    expect(entrarAudio).toHaveBeenCalled();
    rerender(<ConversaDoBoard fala={{ ...base, euNaVoz: true, alternarMic, sairAudio }} euId="u1" />);
    fireEvent.click(screen.getByRole("button", { name: /Abrir o microfone/ }));
    fireEvent.click(screen.getByRole("button", { name: "Sair do áudio" }));
    expect(alternarMic).toHaveBeenCalled();
    expect(sairAudio).toHaveBeenCalled();
    rerender(<ConversaDoBoard fala={{ ...base, aoVivo: false }} euId="u1" />);
    expect(screen.queryByRole("button", { name: /Entrar no áudio/ })).toBeNull();
  });
  it("o balão mostra o texto", () => {
    render(<BalaoDeFala texto="olha esse card" />);
    expect(screen.getByRole("status").textContent).toContain("olha esse card");
  });
});

describe("juntarFalas", () => {
  it("o histórico que chega depois não apaga o que já chegou ao vivo (sem repetir, em ordem)", () => {
    const h = [{ id: "1", userId: "u2", nome: "G", texto: "a", em: "2026-12-05T10:00:00Z" }];
    const vivo = [{ id: "2", userId: "u1", nome: "A", texto: "b", em: "2026-12-05T10:05:00Z" }, { id: "1", userId: "u2", nome: "G", texto: "a", em: "2026-12-05T10:00:00Z" }];
    expect(juntarFalas(h, vivo).map((f) => f.id)).toEqual(["1", "2"]);
  });
});

describe("ConversaDoBoard — histórico que falhou", () => {
  it("avisa e oferece tentar de novo", () => {
    const recarregarHistorico = vi.fn();
    render(<ConversaDoBoard fala={{ ...base, erroHistorico: true, recarregarHistorico }} euId="u1" />);
    fireEvent.click(screen.getByRole("button", { name: "Ver a conversa" }));
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(recarregarHistorico).toHaveBeenCalled();
  });
});

describe("useFalaNoBoard (sem Pusher)", () => {
  it("lê o histórico ao abrir; falar grava e vira o meu balão", async () => {
    const f = vi.spyOn(globalThis, "fetch").mockImplementation(async (url: any, init?: any) => {
      if (init?.method === "POST") return new Response(JSON.stringify({ ok: true, fala: { id: "m2", userId: "u1", nome: "Ana", texto: JSON.parse(init.body).texto, em: "2026-12-05T10:02:00Z" } }), { status: 201 });
      return new Response(JSON.stringify({ falas: [{ id: "m1", userId: "u2", nome: "Giulia", texto: "oi", em: "2026-12-05T10:00:00Z" }] }));
    });
    const { result } = renderHook(() => useFalaNoBoard({ boardId: "b1", euId: "u1", euNome: "Ana" }));
    await waitFor(() => expect(result.current.falas.map((x) => x.texto)).toEqual(["oi"]));
    expect(result.current.baloes).toEqual({});   // histórico não vira balão
    await act(async () => { await result.current.falar("bora estudar"); });
    expect(f.mock.calls.some(([u, i]) => u === "/api/estudos/board/b1/fala" && (i as any)?.method === "POST")).toBe(true);
    expect(result.current.falas.map((x) => x.texto)).toEqual(["oi", "bora estudar"]);
    expect(result.current.baloes.u1.texto).toBe("bora estudar");
    expect(result.current.aoVivo).toBe(false);
  });
});
