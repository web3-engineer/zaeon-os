// @vitest-environment jsdom
/** O modelo 3D sob medida no palco da lição: confere a descrição, conversa com o visor e acompanha o card. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import Cena3D, { ESPERA_DA_CENA, parteDoTexto } from "./Cena3D";
import { CardDoPalcoCtx } from "./Ilustracao";
import { validarCena3D } from "@/lib/visual3d/cena";
import type { CardDoPalco } from "@/lib/ilustracao/estado";

const forma = { tipo: "esfera", em: [0, 0, 0], gira: [0, 0, 0], tam: [1, 1, 1], cor: "#c0392b" };
const BRUTA = { titulo: "Flor em corte", resumo: "Gire e toque.", vistas: [{ id: "fora", nome: "Por fora" }, { id: "dentro", nome: "Por dentro" }],
  partes: [
    { id: "petala", nome: "Pétala", texto: "Atrai o polinizador.", vista: "fora", formas: [forma] },
    { id: "estame", nome: "Estame", texto: "Produz o pólen.", vista: "fora", formas: [forma] },
    { id: "ovario", nome: "Ovário", texto: "Guarda os óvulos.", vista: "dentro", formas: [forma] },
    { id: "ovulo", nome: "Óvulo", texto: "Vira a semente.", vista: "dentro", formas: [forma] },
  ] };
const lida = validarCena3D(BRUTA);
const CENA = lida.ok ? lida.cena : null;

let enviadas: Record<string, unknown>[] = [];
const palco = () => document.querySelector("iframe")!.contentWindow!;
const doPalco = (data: unknown, o: { origin?: string; source?: unknown } = {}) =>
  act(() => { window.dispatchEvent(new MessageEvent("message", { data, origin: o.origin ?? window.location.origin, source: (o.source ?? palco()) as MessageEventSource })); });
const Tela = ({ card }: { card?: CardDoPalco }) => (
  <CardDoPalcoCtx.Provider value={{ card, indice: 0, total: 4 }}><Cena3D dados={BRUTA} palco /></CardDoPalcoCtx.Provider>
);
const abrir = (card?: CardDoPalco) => {
  const r = render(<Tela card={card} />);
  vi.spyOn(palco(), "postMessage").mockImplementation(((m: Record<string, unknown>) => { enviadas.push(m); }) as never);
  return r;
};
const partes = () => [...(screen.queryByRole("navigation", { name: "Partes" })?.querySelectorAll("button") ?? [])].map((b) => b.textContent);

beforeEach(() => { enviadas = []; vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe("Cena3D", () => {
  it("a descrição do teste passa no parser", () => { expect(CENA).not.toBeNull(); });

  it("abre o visor único numa moldura, com a espera, as partes da primeira vista e as vistas", () => {
    abrir();
    expect(document.querySelector("iframe")!.getAttribute("src")).toBe("/visual3d/cenas/visor/index.html");
    expect(document.querySelector("figure")!.getAttribute("data-cena3d")).toBe("chegando");
    expect(screen.getByText("Montando o 3D…")).toBeTruthy();
    expect(partes()).toEqual(["Pétala", "Estame"]);
    expect(screen.getByRole("button", { name: "Por fora" }).getAttribute("aria-pressed")).toBe("true");
    expect((screen.getByRole("button", { name: "Aproximar" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("o visor avisa que está tocando: vai a cena conferida, a vista e a parte; o 'pronto' libera o zoom", () => {
    abrir();
    doPalco({ zaeon: "visual", palco: "tocando" });
    expect(enviadas).toEqual([{ zaeon: "visual", oi: true, cena: CENA, vista: "fora", sel: null }]);
    doPalco({ zaeon: "visual", pronto: true });
    expect(document.querySelector("figure")!.getAttribute("data-cena3d")).toBe("vivo");
    fireEvent.click(screen.getByRole("button", { name: "Aproximar" }));
    expect(enviadas.at(-1)).toEqual({ zaeon: "visual", zoom: 1 });
  });

  it("mensagem de outra origem, de outra janela ou sem a marca não vale", () => {
    abrir();
    doPalco({ zaeon: "visual", palco: "tocando" }, { origin: "https://outro.exemplo" });
    doPalco({ zaeon: "visual", palco: "tocando" }, { source: window });
    doPalco({ palco: "tocando" });
    expect(enviadas).toEqual([]);
  });

  it("escolher uma parte mostra o cartão dela e avisa o visor; de novo, solta; trocar a vista troca as partes", () => {
    abrir();
    fireEvent.click(screen.getByRole("button", { name: "Estame" }));
    expect(enviadas.at(-1)).toEqual({ zaeon: "visual", vista: "fora", sel: "estame" });
    expect(screen.getByRole("heading", { level: 3, name: "Estame" })).toBeTruthy();
    expect(screen.getByText("Produz o pólen.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Estame" }));
    expect(enviadas.at(-1)).toEqual({ zaeon: "visual", vista: "fora", sel: null });
    expect(screen.queryByRole("heading", { level: 3 })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Por dentro" }));
    expect(enviadas.at(-1)).toEqual({ zaeon: "visual", vista: "dentro", sel: null });
    expect(partes()).toEqual(["Ovário", "Óvulo"]);
  });

  it("tocar numa parte dentro do 3D abre o cartão dela; parte que não existe não abre nada", () => {
    abrir();
    doPalco({ zaeon: "visual", sel: "petala" });
    expect(screen.getByRole("heading", { level: 3, name: "Pétala" })).toBeTruthy();
    doPalco({ zaeon: "visual", sel: "inventada" });
    expect(screen.queryByRole("heading", { level: 3 })).toBeNull();
  });

  it("acompanha o card: a parte de que o texto fala acende e a vista dela abre", () => {
    const r = abrir({ tipo: "texto", texto: "Depois da fecundação, o ovário cresce e vira o fruto." });
    // o visor ainda não estava tocando: quando ele chega, recebe a cena já com a parte do card
    doPalco({ zaeon: "visual", palco: "tocando" });
    expect(enviadas.at(-1)).toEqual({ zaeon: "visual", oi: true, cena: CENA, vista: "dentro", sel: "ovario" });
    r.rerender(<Tela card={{ tipo: "texto", texto: "A pétala atrai o polinizador." }} />);
    expect(enviadas.at(-1)).toEqual({ zaeon: "visual", vista: "fora", sel: "petala" });
    r.rerender(<Tela card={{ tipo: "texto", texto: "Depois da fecundação, o ovário cresce e vira o fruto." }} />);
    expect(screen.getByRole("button", { name: "Por dentro" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("heading", { level: 3, name: "Ovário" })).toBeTruthy();
  });

  it("na pergunta os nomes somem: sem lista de partes, sem cartão e sem o título no rótulo", () => {
    const r = abrir({ tipo: "texto", texto: "O estame produz o pólen." });
    expect(screen.getByRole("heading", { level: 3, name: "Estame" })).toBeTruthy();
    r.rerender(<Tela card={{ tipo: "pergunta", texto: "O que produz o pólen?" }} />);
    expect(enviadas.at(-1)).toEqual({ zaeon: "visual", sel: null });
    expect(partes()).toEqual([]);
    expect(screen.queryByRole("heading", { level: 3 })).toBeNull();
    expect(document.querySelector("figure")!.getAttribute("aria-label")).toBe("Modelo 3D");
    expect(document.body.textContent).not.toContain("Estame");
    // as vistas e o zoom continuam
    expect(screen.getByRole("button", { name: "Por dentro" })).toBeTruthy();
  });

  it("o aparelho não abre o 3D (o palco falhou, ou demorou demais): ficam as partes escritas; na pergunta, só o aviso", () => {
    const r = abrir();
    doPalco({ zaeon: "visual", palco: "falhou", porque: "sem WebGPU" });
    expect(screen.getByRole("status").textContent).toBe("Seu aparelho não abriu o 3D ao vivo. As partes continuam aqui.");
    expect(screen.getByText("Guarda os óvulos.")).toBeTruthy();
    r.rerender(<Tela card={{ tipo: "pergunta", texto: "O que guarda os óvulos?" }} />);
    expect(screen.getByRole("status").textContent).toBe("Seu aparelho não abriu o 3D ao vivo.");
    expect(document.body.textContent).not.toContain("Ovário");
    cleanup();
    abrir();
    act(() => { vi.advanceTimersByTime(ESPERA_DA_CENA + 10); });
    expect(document.querySelector("figure")!.getAttribute("data-cena3d")).toBe("parado");
  });

  it("descrição que o parser recusa não chega ao visor", () => {
    render(<Cena3D dados={{ titulo: "x", partes: [{ formas: [{ tipo: "script" }] }] }} />);
    expect(screen.getByText("Não consegui abrir este modelo 3D.")).toBeTruthy();
    expect(document.querySelector("iframe")).toBeNull();
  });
});

describe("parteDoTexto", () => {
  it("acha pelo nome inteiro, sem acento; entre duas, a de nome mais comprido; nome solto dentro de outra palavra não vale", () => {
    expect(parteDoTexto(CENA!, "o OVARIO cresce")?.id).toBe("ovario");
    expect(parteDoTexto(CENA!, "os estames da flor")).toBeNull();
    expect(parteDoTexto(CENA!, "nada daqui")).toBeNull();
  });
});
