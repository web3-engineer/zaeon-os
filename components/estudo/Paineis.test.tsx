// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { BordaArrastavel, BotoesTamanho, chavePaineis, usePaineisSala } from "./Paineis";
import { ArvoreMini } from "./PaineisMini";
import type { NoEstudo } from "@/lib/estudo/tipos";

// o jsdom não tem PointerEvent: sem ele o evento chega sem clientX
if (typeof window !== "undefined" && !("PointerEvent" in window)) {
  class PointerEventFalso extends MouseEvent {
    pointerId: number;
    constructor(tipo: string, init: PointerEventInit = {}) { super(tipo, init); this.pointerId = init.pointerId ?? 1; }
  }
  (window as unknown as { PointerEvent: typeof MouseEvent }).PointerEvent = PointerEventFalso;
}

afterEach(cleanup);
beforeEach(() => localStorage.clear());

function borda(extra: Partial<Parameters<typeof BordaArrastavel>[0]> = {}) {
  const p = { painel: "arvore" as const, lado: "direita" as const, largura: 300, max: 700, onArrastando: vi.fn(), onSoltar: vi.fn(), onNormal: vi.fn(), ...extra };
  render(<BordaArrastavel {...p} />);
  return { p, el: screen.getByRole("separator") };
}

describe("BordaArrastavel", () => {
  it("separador acessível com a largura atual", () => {
    const { el } = borda();
    expect(el.getAttribute("aria-orientation")).toBe("vertical");
    expect(el.getAttribute("aria-valuenow")).toBe("300");
    expect(el.getAttribute("aria-valuemin")).toBe("56");
    expect(el.tabIndex).toBe(0);
  });
  it("setas mudam 16 px (a da árvore cresce para a direita; a da conversa, para a esquerda)", () => {
    const { p, el } = borda();
    fireEvent.keyDown(el, { key: "ArrowRight" });
    expect(p.onSoltar).toHaveBeenLastCalledWith(316);
    fireEvent.keyDown(el, { key: "ArrowLeft" });
    expect(p.onSoltar).toHaveBeenLastCalledWith(284);
    cleanup();
    const c = borda({ painel: "conversa", lado: "esquerda", largura: 360 });
    fireEvent.keyDown(c.el, { key: "ArrowLeft" });
    expect(c.p.onSoltar).toHaveBeenLastCalledWith(376);
  });
  it("minimizado: a seta de crescer volta ao normal; a de encolher não faz nada", () => {
    const { p, el } = borda({ largura: 56 });
    fireEvent.keyDown(el, { key: "ArrowLeft" });
    expect(p.onNormal).not.toHaveBeenCalled();
    expect(p.onSoltar).not.toHaveBeenCalled();
    fireEvent.keyDown(el, { key: "ArrowRight" });
    expect(p.onNormal).toHaveBeenCalledTimes(1);
  });
  it("arrastar mostra ao vivo e solta no fim; duplo clique volta ao normal", () => {
    const { p, el } = borda();
    fireEvent.pointerDown(el, { button: 0, clientX: 500, pointerId: 1 });
    fireEvent.pointerMove(el, { clientX: 380, pointerId: 1 });
    expect(p.onArrastando).toHaveBeenLastCalledWith(180);
    fireEvent.pointerUp(el, { clientX: 380, pointerId: 1 });
    expect(p.onArrastando).toHaveBeenLastCalledWith(null);
    expect(p.onSoltar).toHaveBeenLastCalledWith(180);
    fireEvent.doubleClick(el);
    expect(p.onNormal).toHaveBeenCalled();
  });
});

describe("BotoesTamanho e usePaineisSala", () => {
  it("o tamanho atual fica marcado; clicar muda", () => {
    const onTamanho = vi.fn();
    render(<BotoesTamanho painel="conversa" tamanho="normal" onTamanho={onTamanho} />);
    expect(screen.getByRole("button", { name: "A conversa no tamanho normal" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Expandir a conversa" }));
    expect(onTamanho).toHaveBeenCalledWith("expandido");
  });
  it("guarda por conta no localStorage e relê ao montar; outra conta não herda", () => {
    const { result, unmount } = renderHook(() => usePaineisSala("ana"));
    act(() => result.current.mudar("arvore", { tamanho: "mini" }));
    expect(JSON.parse(localStorage.getItem(chavePaineis("ana"))!).arvore).toEqual({ tamanho: "mini" });
    unmount();
    expect(renderHook(() => usePaineisSala("ana")).result.current.estado.arvore).toEqual({ tamanho: "mini" });
    expect(renderHook(() => usePaineisSala("bia")).result.current.estado.arvore).toEqual({ tamanho: "normal" });
  });
  it("mescla com o que outra aba salvou e acompanha a mudança dela", () => {
    const { result } = renderHook(() => usePaineisSala("ana"));
    // outra aba minimizou a conversa
    const salvo = JSON.stringify({ arvore: { tamanho: "normal" }, conversa: { tamanho: "mini" } });
    localStorage.setItem(chavePaineis("ana"), salvo);
    act(() => { window.dispatchEvent(new StorageEvent("storage", { key: chavePaineis("ana"), newValue: salvo })); });
    expect(result.current.estado.conversa).toEqual({ tamanho: "mini" });
    // esta aba expande a árvore: a conversa minimizada da outra continua
    act(() => result.current.mudar("arvore", { tamanho: "expandido" }));
    expect(JSON.parse(localStorage.getItem(chavePaineis("ana"))!)).toEqual({ arvore: { tamanho: "expandido" }, conversa: { tamanho: "mini" } });
  });
});

describe("ArvoreMini", () => {
  const no = (id: string, tipo: NoEstudo["tipo"], titulo: string, filhos: NoEstudo[] = []): NoEstudo => ({ id, tipo, titulo, filhos });
  const arvore = [no("m1", "modulo", "Esqueleto", [no("l1", "licao", "Crânio"), no("l2", "licao", "Coluna")])];
  it("só engrenagens de módulos e lições, com nome e estado no rótulo; clicar escolhe a lição (módulo = a 1ª dele)", () => {
    const onEscolher = vi.fn(), onAbrir = vi.fn();
    render(<ArvoreMini arvore={arvore} estadoDe={(n) => (n.id === "l1" ? "feita" : "agora")} licao="l2" onEscolher={onEscolher} onAbrir={onAbrir} />);
    expect(screen.getByRole("button", { name: "1.2 Coluna (agora)" }).getAttribute("aria-current")).toBe("step");
    fireEvent.click(screen.getByRole("button", { name: "1.1 Crânio (feita)" }));
    expect(onEscolher).toHaveBeenLastCalledWith("l1");
    fireEvent.click(screen.getByRole("button", { name: "1 Esqueleto (agora)" }));
    expect(onEscolher).toHaveBeenLastCalledWith("l1");
    fireEvent.click(screen.getByRole("button", { name: "Abrir a árvore" }));
    expect(onAbrir).toHaveBeenCalled();
    expect(document.querySelectorAll("[data-engrenagem]")).toHaveLength(3);
  });
  it("mostra em que etapa a pessoa está, e só gira a engrenagem dela e a do módulo", () => {
    render(<ArvoreMini arvore={arvore} estadoDe={(n) => (n.id === "l1" ? "feita" : "agora")} licao="l2" onEscolher={vi.fn()} onAbrir={vi.fn()} />);
    expect(screen.getByLabelText("Etapa 2 de 2").textContent).toBe("2/2");
    expect([...document.querySelectorAll("[data-gira]")].map((e) => e.closest("li")!.querySelector("button")!.getAttribute("aria-label"))).toEqual(["1 Esqueleto (agora)", "1.2 Coluna (agora)"]);
  });
});

describe("#947: os nomes para o leitor de tela", () => {
  it("“Largura da árvore” e “Tamanho da conversa” (antes faltava o “a”: “Largura d árvore”)", () => {
    borda();
    expect(screen.getByRole("separator").getAttribute("aria-label")).toMatch(/^Largura da árvore \(/);
    cleanup();
    borda({ painel: "conversa", lado: "esquerda" });
    expect(screen.getByRole("separator").getAttribute("aria-label")).toMatch(/^Largura da conversa \(/);
    cleanup();
    render(<BotoesTamanho painel="conversa" tamanho="normal" onTamanho={() => {}} />);
    expect(screen.getByRole("group", { hidden: true }).getAttribute("aria-label")).toBe("Tamanho da conversa");
  });
});
