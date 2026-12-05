// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, renderHook, act } from "@testing-library/react";
import RodaDaTurma from "./RodaDaTurma";
import { SALA_EXEMPLO, VIVO_PREVIA } from "./previa";
import { useSalaAoVivo } from "./useSalaAoVivo";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("RodaDaTurma", () => {
  it("rostos da turma, balão de quem falou (pessoa e agente) e quem está no áudio com o microfone aberto", () => {
    render(<RodaDaTurma turma={SALA_EXEMPLO.turma} euId="u1" vivo={VIVO_PREVIA} />);
    expect(screen.getByText(/limite de 1\/x/)).toBeTruthy();
    expect(screen.getByText(/escrevam pronto/)).toBeTruthy();
    expect(screen.getByLabelText(/Giulia: na sala, no áudio, microfone aberto/)).toBeTruthy();
    expect(screen.getByLabelText(/Caio: fora da sala/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Abrir o microfone" })).toBeTruthy();
  });
  it("falar com a turma usa o canal (vivo.falar) e limpa o campo", async () => {
    const falar = vi.fn(async () => true);
    render(<RodaDaTurma turma={SALA_EXEMPLO.turma} euId="u1" vivo={{ ...VIVO_PREVIA, falar }} />);
    fireEvent.change(screen.getByRole("textbox", { name: "Falar com a turma" }), { target: { value: "pronto" } });
    fireEvent.click(screen.getByRole("button", { name: "Falar" }));
    await waitFor(() => expect(falar).toHaveBeenCalledWith("pronto"));
    expect((screen.getByRole("textbox", { name: "Falar com a turma" }) as HTMLInputElement).value).toBe("");
  });
  it("fora do áudio: Entrar no áudio; sem tempo real, nada de áudio", () => {
    const entrarAudio = vi.fn(async () => undefined);
    const { rerender } = render(<RodaDaTurma turma={SALA_EXEMPLO.turma} euId="u1" vivo={{ ...VIVO_PREVIA, euNaVoz: false, entrarAudio }} />);
    fireEvent.click(screen.getByRole("button", { name: /Entrar no áudio/ }));
    expect(entrarAudio).toHaveBeenCalled();
    rerender(<RodaDaTurma turma={SALA_EXEMPLO.turma} euId="u1" vivo={{ ...VIVO_PREVIA, aoVivo: false, euNaVoz: false }} />);
    expect(screen.queryByRole("button", { name: /Entrar no áudio/ })).toBeNull();
  });
});

describe("useSalaAoVivo (sem Pusher)", () => {
  it("falar manda pela conversa da turma e o meu balão aparece", async () => {
    const f = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 201 }));
    const { result } = renderHook(() => useSalaAoVivo({ salaId: "s1", canalId: "c1", euId: "u1", euNome: "Ana" }));
    await act(async () => { await result.current.falar("pronto"); });
    expect(f.mock.calls[0][0]).toBe("/api/canal/c1/mensagem");
    expect(JSON.parse((f.mock.calls[0][1] as any).body)).toEqual({ texto: "pronto" });
    expect(result.current.baloes.u1.texto).toBe("pronto");
    expect(result.current.aoVivo).toBe(false);
  });
});
