// @vitest-environment jsdom
/** Estudo como artefato na lista de conversas: "Virar estudo" no menu e a etiqueta com o nome do estudo — só com a flag. */
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import pt from "../../public/locales/pt/common.json";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const flag = vi.hoisted(() => ({ v: false as boolean | null }));
vi.mock("@/components/estudo/useEstudoFlag", () => ({ useEstudoFlag: () => flag.v }));
const abrirEstudo = vi.hoisted(() => vi.fn());
vi.mock("@/lib/chat/conversasNav", async (orig) => ({ ...(await orig<typeof import("@/lib/chat/conversasNav")>()), abrirEstudo }));

import ConversasSidebar from "@/components/chat/ConversasSidebar";

const i18n = createInstance();
const ok = (b: unknown, status = 200) => ({ ok: status < 400, status, json: async () => b }) as Response;
const agora = Date.now();
const threads = [
  { id: "t1", titulo: "Ossos do crânio", criadaEm: agora, tocadaEm: agora, estudoId: "e1", estudoTitulo: "Anatomia" },
  { id: "t2", titulo: "Limites", criadaEm: agora - 1, tocadaEm: agora },
];
const h = () => ({ aoTrocar: vi.fn(), aoCriar: vi.fn(), aoFechar: vi.fn(), aoRenomear: vi.fn(), aoCriarSub: vi.fn() });
const desenhar = (sala = "estudos") => render(<I18nextProvider i18n={i18n}><ConversasSidebar sala={sala} threads={threads} ativa="t2" {...h()} /></I18nextProvider>);

beforeEach(async () => {
  await i18n.init({ lng: "pt", resources: { pt: { translation: pt } } });
  localStorage.clear();
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as any;
  abrirEstudo.mockReset();
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("ConversasSidebar × estudo como artefato", () => {
  it("flag desligada: nada muda — sem Virar estudo, sem etiqueta", () => {
    flag.v = false;
    desenhar();
    expect(screen.queryByRole("button", { name: /Virar estudo/ })).toBeNull();
    expect(screen.queryByText("Anatomia")).toBeNull();
  });

  it("flag carregando: também nada", () => {
    flag.v = null;
    desenhar();
    expect(screen.queryByRole("button", { name: /Virar estudo/ })).toBeNull();
    expect(screen.queryByText("Anatomia")).toBeNull();
  });

  it("flag ligada: a conversa com estudo mostra a etiqueta com o nome dele", () => {
    flag.v = true;
    desenhar();
    const etiqueta = screen.getByText("Anatomia");
    expect(etiqueta.getAttribute("title")).toBe("Estudo: Anatomia");
  });

  it("flag ligada: Virar estudo cria pela conversa e abre o estudo", async () => {
    flag.v = true;
    const f = vi.spyOn(globalThis, "fetch").mockResolvedValue(ok({ ok: true, id: "e7", rev: 0 }));
    desenhar();
    // a conversa que já é estudo não oferece virar de novo
    expect(screen.queryByRole("button", { name: "Virar estudo · Ossos do crânio" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Virar estudo · Limites" }));
    await waitFor(() => expect(abrirEstudo).toHaveBeenCalledWith("e7"));
    expect(String(f.mock.calls[0]![0])).toBe("/api/estudo");
    expect(JSON.parse((f.mock.calls[0]![1] as RequestInit).body as string)).toEqual({ deConversa: "t2" });
  });

  it("a conversa já tinha estudo (409): abre o que existe", async () => {
    flag.v = true;
    vi.spyOn(globalThis, "fetch").mockResolvedValue(ok({ error: "Conflito", estudoId: "e3" }, 409));
    desenhar();
    fireEvent.click(screen.getByRole("button", { name: "Virar estudo · Limites" }));
    await waitFor(() => expect(abrirEstudo).toHaveBeenCalledWith("e3"));
  });

  it("falhou: avisa e não abre nada", async () => {
    flag.v = true;
    vi.spyOn(globalThis, "fetch").mockResolvedValue(ok({ error: "x" }, 500));
    const alerta = vi.spyOn(window, "alert").mockImplementation(() => {});
    desenhar();
    fireEvent.click(screen.getByRole("button", { name: "Virar estudo · Limites" }));
    await waitFor(() => expect(alerta).toHaveBeenCalledWith("Não consegui virar esta conversa em estudo agora. Tente de novo."));
    expect(abrirEstudo).not.toHaveBeenCalled();
  });

  it("a Sala de Pesquisa não ganha o Virar estudo", () => {
    flag.v = true;
    desenhar("pesquisa");
    expect(screen.queryByRole("button", { name: /Virar estudo/ })).toBeNull();
  });
});
