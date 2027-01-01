// @vitest-environment jsdom
/** #713: no celular, as opções da conversa ficam recolhidas num botão da caixa de texto; no computador, sempre à vista. */
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent, act } from "@testing-library/react";

// #733: o microfone do teste é controlável (ouvindo, já ouviu, aviso)
const mic = vi.hoisted(() => ({ estado: { listening: false, supported: false, ouviu: false, aviso: null as string | null }, start: vi.fn(), stop: vi.fn(), avisar: vi.fn(async (_l: boolean) => {}) }));
vi.mock("@/lib/voice/useSTT", () => ({
  default: () => ({ toggle: () => {}, start: mic.start, stop: mic.stop, limparAviso: () => {}, ...mic.estado }),
  TEXTO_AVISO_STT: { desligou: "O microfone desligou depois da pausa. Toque nele para falar de novo.", negado: "bloqueado", "sem-som": "Não ouvi nada.", "sem-rede": "sem internet", falhou: "falhou" },
}));
vi.mock("@/lib/ui/autofoco", () => ({ useAutoFoco: () => {} }));
vi.mock("@/lib/research/zaeonEventos", () => ({ avisarMicrofone: (l: boolean) => mic.avisar(l) }));
import CoworkComposer from "./CoworkComposer";

afterEach(cleanup);
const base = { value: "", onChange: () => {}, onSubmit: () => {}, onToggleStudio: () => {} };

describe("CoworkComposer · opções da conversa (#713)", () => {
  it("as opções começam escondidas só no celular, e o botão abre e fecha", () => {
    const r = render(<CoworkComposer {...base} opcoes={<span>Modo pesquisa</span>} />);
    const caixa = r.container.querySelector("#opcoes-da-conversa")!;
    expect(caixa.className).toBe("hidden sm:block [@media(max-height:640px)]:!hidden");
    const botao = r.getByRole("button", { name: "Mostrar as opções da conversa" });
    expect(botao.className).toContain("sm:hidden");
    // #728: em tela baixa e larga o botão volta (senão as opções somem sem jeito de abrir)
    expect(botao.className).toContain("[@media(max-height:640px)]:!flex");
    fireEvent.click(botao);
    expect(caixa.className).toBe("");
    expect(r.getByRole("button", { name: "Esconder as opções da conversa" }).getAttribute("aria-expanded")).toBe("true");
  });
  it("opção ligada (modo pesquisa): o botão ganha um ponto", () => {
    const r = render(<CoworkComposer {...base} opcoes={<span>x</span>} opcoesAtivas />);
    expect(r.getByRole("button", { name: "Mostrar as opções da conversa" }).querySelector("span")).not.toBeNull();
  });
  it("sem opções, nem o botão aparece; os anexos (children) ficam sempre à vista", () => {
    const r = render(<CoworkComposer {...base}><span>anexo.pdf</span></CoworkComposer>);
    expect(r.queryByRole("button", { name: /opções da conversa/ })).toBeNull();
    expect(r.getByText("anexo.pdf")).toBeTruthy();
  });
  it("os botões da caixa têm 44 px no celular", () => {
    const r = render(<CoworkComposer {...base} />);
    expect(r.getByRole("button", { name: "Anexar arquivo" }).className).toContain("w-11 h-11 sm:w-10 sm:h-10");
  });
});

describe("CoworkComposer · microfone (#733)", () => {
  afterEach(() => { mic.estado = { listening: false, supported: false, ouviu: false, aviso: null }; });
  it("gravando: diz que está ouvindo; depois de ouvir, que desliga sozinho", () => {
    mic.estado = { listening: true, supported: true, ouviu: false, aviso: null };
    const r = render(<CoworkComposer {...base} />);
    expect(r.getByRole("status").textContent).toMatch(/Ouvindo… pode falar/);
    cleanup();
    mic.estado = { listening: true, supported: true, ouviu: true, aviso: null };
    const r2 = render(<CoworkComposer {...base} />);
    expect(r2.getByRole("status").textContent).toMatch(/desliga sozinho/);
  });
  it("desligou sem a pessoa pedir: mostra o motivo", () => {
    mic.estado = { listening: false, supported: true, ouviu: true, aviso: "desligou" };
    const r = render(<CoworkComposer {...base} />);
    expect(r.getByRole("status").textContent).toMatch(/desligou depois da pausa/);
  });
  it("sem microfone no navegador (Firefox): nada aparece", () => {
    const r = render(<CoworkComposer {...base} />);
    expect(r.queryByRole("status")).toBeNull();
  });
});

describe("#756 · microfone com a avatar: prepara (ela congela pensativa) e só então liga", () => {
  afterEach(() => { mic.estado = { listening: false, supported: false, ouviu: false, aviso: null }; mic.start.mockReset(); mic.stop.mockReset(); mic.avisar.mockReset(); mic.avisar.mockImplementation(async () => {}); });
  it("tocou no 🎤: 'Preparando o microfone…' enquanto a avatar congela; depois liga", async () => {
    mic.estado = { listening: false, supported: true, ouviu: false, aviso: null };
    let soltar!: () => void;
    mic.avisar.mockImplementation((l: boolean) => (l ? new Promise<void>((r) => { soltar = r; }) : Promise.resolve()));
    const r = render(<CoworkComposer {...base} />);
    fireEvent.click(r.getByRole("button", { name: "Falar" }));
    expect(mic.avisar).toHaveBeenCalledWith(true);
    expect(r.getByRole("status").textContent).toMatch(/Preparando o microfone…/);
    expect(mic.start).not.toHaveBeenCalled();   // ainda não: espera a avatar congelar
    expect(r.getByRole("button", { name: "Parar gravação" })).toBeTruthy();
    await act(async () => { soltar(); });
    expect(mic.start).toHaveBeenCalledTimes(1);
  });
  it("tocou de novo enquanto preparava: cancela, não liga, e a avatar descongela", async () => {
    mic.estado = { listening: false, supported: true, ouviu: false, aviso: null };
    let soltar!: () => void;
    mic.avisar.mockImplementation((l: boolean) => (l ? new Promise<void>((r) => { soltar = r; }) : Promise.resolve()));
    const r = render(<CoworkComposer {...base} />);
    fireEvent.click(r.getByRole("button", { name: "Falar" }));
    fireEvent.click(r.getByRole("button", { name: "Parar gravação" }));
    await act(async () => { soltar(); });
    expect(mic.start).not.toHaveBeenCalled();
    expect(mic.avisar).toHaveBeenLastCalledWith(false);
  });
  it("o microfone desligou (pausa, aviso…): a avatar descongela", async () => {
    mic.estado = { listening: false, supported: true, ouviu: false, aviso: null };
    const r = render(<CoworkComposer {...base} />);
    await act(async () => { fireEvent.click(r.getByRole("button", { name: "Falar" })); });
    expect(mic.start).toHaveBeenCalled();
    mic.estado = { listening: true, supported: true, ouviu: true, aviso: null };
    r.rerender(<CoworkComposer {...base} value="x" />);
    expect(mic.avisar).not.toHaveBeenCalledWith(false);
    mic.estado = { listening: false, supported: true, ouviu: true, aviso: "desligou" };
    r.rerender(<CoworkComposer {...base} value="xy" />);
    expect(mic.avisar).toHaveBeenLastCalledWith(false);
  });
});

describe("CoworkComposer · Enter durante a resposta", () => {
  it("com resposta saindo, Enter põe na fila em vez de enviar; parado, envia; caixa vazia não faz nada", () => {
    const onSubmit = vi.fn(), onFila = vi.fn();
    const r = render(<CoworkComposer {...base} value="e depois?" onSubmit={onSubmit} onFila={onFila} busy />);
    const caixa = () => r.container.querySelector("textarea")!;
    fireEvent.keyDown(caixa(), { key: "Enter" }); expect(onFila).toHaveBeenCalledTimes(1); expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.keyDown(caixa(), { key: "Enter", shiftKey: true }); expect(onFila).toHaveBeenCalledTimes(1);
    r.rerender(<CoworkComposer {...base} value="   " onSubmit={onSubmit} onFila={onFila} busy />);
    fireEvent.keyDown(caixa(), { key: "Enter" }); expect(onFila).toHaveBeenCalledTimes(1);
    r.rerender(<CoworkComposer {...base} value="e depois?" onSubmit={onSubmit} onFila={onFila} />);
    fireEvent.keyDown(caixa(), { key: "Enter" }); expect(onSubmit).toHaveBeenCalledTimes(1); expect(onFila).toHaveBeenCalledTimes(1);
  });
});

describe("CoworkComposer · parar a resposta", () => {
  it("com resposta saindo e quem saiba parar, o enviar vira parar; parado, ou sem quem pare, não aparece", () => {
    const onStop = vi.fn(), onSubmit = vi.fn();
    const r = render(<CoworkComposer {...base} value="" onSubmit={onSubmit} onStop={onStop} busy />);
    const parar = () => r.container.querySelector("[data-parar]") as HTMLButtonElement | null;
    expect(parar()!.getAttribute("aria-label")).toBe("Parar a resposta");
    fireEvent.click(parar()!); expect(onStop).toHaveBeenCalledTimes(1); expect(onSubmit).not.toHaveBeenCalled();
    r.rerender(<CoworkComposer {...base} value="" onSubmit={onSubmit} onStop={onStop} />); expect(parar()).toBeNull();
    r.rerender(<CoworkComposer {...base} value="" onSubmit={onSubmit} busy />); expect(parar()).toBeNull();
  });
});
