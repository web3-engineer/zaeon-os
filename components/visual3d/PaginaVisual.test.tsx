// @vitest-environment jsdom
/** A página viva do visual 3D: conversa com o palco por mensagens, guarda a parte no endereço e nunca fica em branco. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import PaginaVisual, { ESPERA_DO_3D } from "./PaginaVisual";
import { visualDaCena, visualDoSlug } from "@/lib/visual3d/acervo";

const PEIXE = visualDoSlug("peixe-osseo")!;
let enviadas: { m: Record<string, unknown>; para: string }[] = [];
const palco = () => document.querySelector("iframe")!.contentWindow!;
/** uma mensagem chegando do palco (mesma origem, vinda da moldura) */
const doPalco = (data: unknown, o: { origin?: string; source?: unknown } = {}) =>
  act(() => { window.dispatchEvent(new MessageEvent("message", { data, origin: o.origin ?? window.location.origin, source: (o.source ?? palco()) as MessageEventSource })); });
const abrir = (endereco = "/visual/peixe-osseo") => {
  window.history.replaceState(null, "", endereco);
  const r = render(<PaginaVisual visual={PEIXE} />);
  vi.spyOn(palco(), "postMessage").mockImplementation(((m: Record<string, unknown>, para: string) => { enviadas.push({ m, para }); }) as never);
  return r;
};
const lista = () => screen.getAllByRole("navigation", { name: "Partes" })[0]!;
const nomes = () => [...lista().querySelectorAll("button")].map((b) => b.textContent);
const parte = (nome: string) => [...lista().querySelectorAll("button")].find((b) => b.textContent === nome)!;

beforeEach(() => {
  enviadas = []; vi.useFakeTimers();
  // o jsdom não tem matchMedia (o botão de vidro pergunta se a pessoa pediu menos movimento)
  Object.defineProperty(window, "matchMedia", { configurable: true, value: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) });
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); window.history.replaceState(null, "", "/"); });

describe("PaginaVisual", () => {
  it("abre com o palco do visual numa moldura, a primeira vista e a imagem parada enquanto o 3D não chega", () => {
    abrir();
    expect(document.querySelector("iframe")!.getAttribute("src")).toBe("/visual3d/cenas/peixe-osseo/index.html");
    expect(screen.getByRole("heading", { level: 1, name: "Peixe ósseo" })).toBeTruthy();
    expect(screen.getAllByRole("status")[0]!.textContent).toBe("Montando o 3D…");
    expect(document.querySelector("main img")!.getAttribute("src")).toBe("/visual3d/cenas/peixe-osseo/capa.png");
    expect((document.querySelector("main img") as HTMLElement).style.opacity).toBe("1");
    expect(screen.getByRole("button", { name: "Por fora" }).getAttribute("aria-pressed")).toBe("true");
    expect(nomes()).toContain("Nadadeira caudal");
    expect(nomes()).not.toContain("Coração");
  });

  it("quando o palco começa a tocar, manda a vista e a parte de agora; o 'pronto' da cena tira a imagem", () => {
    abrir();
    doPalco({ zaeon: "visual", palco: "tocando" });
    expect(enviadas).toEqual([{ m: { zaeon: "visual", oi: true, vista: "fora", sel: null }, para: window.location.origin }]);
    doPalco({ zaeon: "visual", pronto: true, vista: "fora", sel: null });
    expect(screen.getAllByRole("status")[0]!.textContent).toBe("Arraste para girar. Toque numa parte.");
    expect((document.querySelector("main img") as HTMLElement).style.opacity).toBe("0");
  });

  it("escolher uma parte na lista: avisa a cena, mostra o cartão e põe a parte no endereço; de novo, solta", () => {
    abrir();
    fireEvent.click(parte("Nadadeira caudal"));
    expect(enviadas.at(-1)!.m).toEqual({ zaeon: "visual", vista: "fora", sel: "caudal" });
    expect(screen.getAllByRole("heading", { level: 2, name: "Nadadeira caudal" }).length).toBeGreaterThan(0);
    expect(window.location.pathname + window.location.search).toBe("/visual/peixe-osseo?parte=caudal");
    fireEvent.click(parte("Nadadeira caudal"));
    expect(enviadas.at(-1)!.m).toEqual({ zaeon: "visual", vista: "fora", sel: null });
    expect(screen.queryByRole("heading", { level: 2 })).toBeNull();
    expect(window.location.search).toBe("");
  });

  it("trocar de vista muda a lista, solta a parte e avisa a cena", () => {
    abrir();
    fireEvent.click(parte("Olho"));
    fireEvent.click(screen.getByRole("button", { name: "Por dentro" }));
    expect(enviadas.at(-1)!.m).toEqual({ zaeon: "visual", vista: "dentro", sel: null });
    expect(nomes()).toContain("Bexiga natatória");
    expect(nomes()).not.toContain("Olho");
    expect(window.location.search).toBe("");
  });

  it("um toque numa parte dentro do 3D chega aqui: cartão e endereço acompanham; parte desconhecida não entra", () => {
    abrir();
    doPalco({ zaeon: "visual", sel: "olho" });
    expect(screen.getAllByRole("heading", { level: 2, name: "Olho" }).length).toBeGreaterThan(0);
    expect(window.location.search).toBe("?parte=olho");
    doPalco({ zaeon: "visual", sel: "<img src=x>" });
    expect(screen.queryByRole("heading", { level: 2 })).toBeNull();
    expect(window.location.search).toBe("");
  });

  it("link com ?parte= abre já na parte e na vista dela; valor torto é ignorado", () => {
    abrir("/visual/peixe-osseo?parte=bexiga");
    expect(screen.getByRole("button", { name: "Por dentro" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getAllByRole("heading", { level: 2, name: "Bexiga natatória" }).length).toBeGreaterThan(0);
    doPalco({ zaeon: "visual", palco: "tocando" });
    expect(enviadas.at(-1)!.m).toEqual({ zaeon: "visual", oi: true, vista: "dentro", sel: "bexiga" });
    cleanup();
    abrir("/visual/peixe-osseo?parte=nada&estudo=123");
    expect(screen.queryByRole("heading", { level: 2 })).toBeNull();
    expect(window.location.pathname + window.location.search).toBe("/visual/peixe-osseo");
  });

  it("só ouve o palco: outra origem, outra janela ou mensagem sem a marca não mexem em nada", () => {
    abrir();
    doPalco({ zaeon: "visual", sel: "olho" }, { origin: "https://outro.exemplo" });
    doPalco({ zaeon: "visual", sel: "olho" }, { source: window });
    doPalco({ sel: "olho" });
    doPalco("olho");
    expect(screen.queryByRole("heading", { level: 2 })).toBeNull();
    expect(screen.getAllByRole("status")[0]!.textContent).toBe("Montando o 3D…");
  });

  it("o 3D não veio (falhou ou demorou demais): fica a imagem, com o aviso, e as partes continuam podendo ser lidas", async () => {
    abrir();
    doPalco({ zaeon: "visual", palco: "falhou", porque: "sem WebGPU" });
    expect(screen.getAllByRole("status")[0]!.textContent).toContain("não abriu o 3D ao vivo");
    expect(screen.getByRole("img", { name: "Peixe ósseo: imagem da cena" })).toBeTruthy();
    expect((screen.getByRole("button", { name: "Aproximar" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(parte("Opérculo"));
    expect(screen.getAllByRole("heading", { level: 2, name: "Opérculo" }).length).toBeGreaterThan(0);
    cleanup();
    abrir();
    await act(async () => { await vi.advanceTimersByTimeAsync(ESPERA_DO_3D + 10); });
    expect(screen.getAllByRole("status")[0]!.textContent).toContain("não abriu o 3D ao vivo");
  });

  it("zoom manda o passo para a cena", () => {
    abrir();
    doPalco({ zaeon: "visual", pronto: true });
    fireEvent.click(screen.getByRole("button", { name: "Aproximar" }));
    fireEvent.click(screen.getByRole("button", { name: "Afastar" }));
    expect(enviadas.slice(-2).map((x) => x.m)).toEqual([{ zaeon: "visual", zoom: 1 }, { zaeon: "visual", zoom: -1 }]);
  });

  it("Compartilhar copia o endereço público do visual, com a parte escolhida e nada mais", async () => {
    const escrever = vi.fn(async () => {});
    Object.defineProperty(navigator, "clipboard", { value: { writeText: escrever }, configurable: true });
    Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
    abrir();
    fireEvent.click(parte("Linha lateral"));
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Compartilhar" })); });
    expect(escrever).toHaveBeenCalledWith(`${window.location.origin}/visual/peixe-osseo?parte=lateral`);
    expect(screen.getByText("Link copiado")).toBeTruthy();
  });

  describe("visual que o gerador de estudos escreveu", () => {
    const forma = { tipo: "esfera" as const, em: [0, 0, 0] as [number, number, number], gira: [0, 0, 0] as [number, number, number], tam: [1, 1, 1], pontos: [], cor: "#c0392b", brilho: 0, espelha: false };
    const CENA = { titulo: "Coração humano", resumo: "Gire e toque.", vistas: [{ id: "fora", nome: "Por fora" }, { id: "camaras", nome: "As câmaras" }],
      partes: [{ id: "aorta", nome: "Aorta", texto: "Leva o sangue ao corpo.", vista: "fora", formas: [forma] }, { id: "septo", nome: "Septo", texto: "Separa os lados.", vista: "camaras", formas: [forma] }] };
    const ENDERECO = `/visual/e/${"a".repeat(24)}-AbCdEfGh12345678`;
    const abrirGerado = (endereco = ENDERECO) => {
      window.history.replaceState(null, "", endereco);
      render(<PaginaVisual visual={visualDaCena(CENA, ENDERECO)} cena={CENA} />);
      vi.spyOn(palco(), "postMessage").mockImplementation(((m: Record<string, unknown>, para: string) => { enviadas.push({ m, para }); }) as never);
    };

    it("abre o visor único, sem imagem de capa, e entrega a descrição da cena quando o palco começa a tocar", () => {
      abrirGerado();
      expect(document.querySelector("iframe")!.getAttribute("src")).toBe("/visual3d/cenas/visor/index.html");
      expect(document.querySelector("main img")).toBeNull();
      expect(screen.getByRole("heading", { level: 1, name: "Coração humano" })).toBeTruthy();
      doPalco({ zaeon: "visual", palco: "tocando" });
      expect(enviadas).toEqual([{ m: { zaeon: "visual", oi: true, cena: CENA, vista: "fora", sel: null }, para: window.location.origin }]);
      doPalco({ zaeon: "visual", pronto: true });
      expect(screen.getAllByRole("status")[0]!.textContent).toBe("Arraste para girar. Toque numa parte.");
    });

    it("as vistas e as partes vêm da descrição; a parte escolhida vai para o endereço público do visual", () => {
      abrirGerado();
      expect(nomes()).toEqual(["Aorta"]);
      fireEvent.click(screen.getByRole("button", { name: "As câmaras" }));
      expect(nomes()).toEqual(["Septo"]);
      fireEvent.click(parte("Septo"));
      expect(enviadas.at(-1)!.m).toEqual({ zaeon: "visual", vista: "camaras", sel: "septo" });
      expect(window.location.pathname + window.location.search).toBe(`${ENDERECO}?parte=septo`);
    });

    it("link com ?parte= abre na vista da parte; o 3D não veio: fica o aviso (sem imagem) e as partes continuam lidas", () => {
      abrirGerado(`${ENDERECO}?parte=septo`);
      expect(screen.getByRole("button", { name: "As câmaras" }).getAttribute("aria-pressed")).toBe("true");
      expect(screen.getAllByRole("heading", { level: 2, name: "Septo" }).length).toBeGreaterThan(0);
      doPalco({ zaeon: "visual", palco: "falhou" });
      expect(screen.getAllByRole("status")[0]!.textContent).toContain("não abriu o 3D ao vivo");
      expect(document.querySelector("main img")).toBeNull();
      expect(document.body.textContent).toContain("As partes e as explicações continuam aqui");
    });

    it("Compartilhar copia o endereço do visual gerado (id + chave), com a parte e nada do estudo", async () => {
      const escrever = vi.fn(async (_t: string) => {});
      Object.defineProperty(navigator, "clipboard", { value: { writeText: escrever }, configurable: true });
      Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
      abrirGerado();
      fireEvent.click(parte("Aorta"));
      await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Compartilhar" })); });
      expect(escrever).toHaveBeenCalledWith(`${window.location.origin}${ENDERECO}?parte=aorta`);
    });
  });
});
