// @vitest-environment jsdom
/**
 * #983 PR 2 — o menu da mensagem flutuando (achados D/G) e os acabamentos: "Você" na citação (A), o cursor no fim ao
 * editar (B), "Copiado" (C) e o selo do dia que some ao parar de rolar.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, within, act } from "@testing-library/react";

vi.mock("@/lib/ui/useIsMobile", () => ({ useIsMobile: () => false, QUERY_MOBILE: "", QUERY_CELULAR: "", QUERY_CELULAR_DEITADO: "" }));
vi.mock("@/components/study/ChatMarkdown", () => ({ default: ({ text }: any) => <div>{text}</div> }));
vi.mock("@/components/agents/AgentAvatar", () => ({ default: ({ nome }: any) => <span data-agent-avatar="" aria-hidden>{nome?.[0]}</span> }));
const ouvintes: Record<string, (d: any) => void> = {};
vi.mock("pusher-js", () => ({ default: class { subscribe() { return { bind(ev: string, fn: (d: any) => void) { ouvintes[ev] = fn; } }; } unsubscribe() {} disconnect() {} } }));

import Mensagens from "./Mensagens";

const EU = "a".repeat(24), GI = "b".repeat(24);
const CANAL_GI = "f".repeat(24);
const M1 = "1".repeat(24), M2 = "2".repeat(24);
const em = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
const msg = (id: string, autorId: string, texto: string, min: number, o: object = {}) => ({ id, canalId: CANAL_GI, autorTipo: "humano", autorId, texto, mencoes: [], createdAt: em(min), autorNome: autorId === EU ? "Eu" : "Giulia", autorAvatar: null, ...o });

const st: any = {};
const resp = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });
const lista = () => ({
  agentes: [],
  conversas: st.arquivada ? [] : [{ id: CANAL_GI, tipo: "pessoa", chave: GI, titulo: "Giulia", avatar: null, ultima: { texto: st.previa ?? "oi", em: em(1), autorNome: "Giulia" }, naoLidas: 0, vistoEm: em(0) }],
  arquivadas: st.arquivada ? [{ id: CANAL_GI, tipo: "pessoa", chave: GI, titulo: "Giulia", avatar: null, ultima: { texto: "oi", em: em(1), autorNome: "Giulia" }, naoLidas: 0, arquivada: true }] : [],
});

beforeEach(() => {
  sessionStorage.clear(); localStorage.clear();
  for (const k of Object.keys(ouvintes)) delete ouvintes[k];
  Object.assign(st, { previa: undefined, chamadas: [], falha: null as null | string, arquivada: false, msgs: [msg(M1, GI, "qual é a prova de amanhã?", 3), msg(M2, EU, "acho que bio", 2)] });
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url), metodo = init?.method ?? "GET";
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    if (metodo !== "GET") st.chamadas.push([metodo, u, body]);
    if (st.falha && u.includes(st.falha)) return resp(500, { error: "falhou" });
    if (u === "/api/mensagens/arquivar") { st.arquivada = body.arquivada; return resp(200, { ok: true }); }
    if (u === "/api/mensagens/apagar") return resp(200, { ok: true });
    if (u.startsWith("/api/mensagens")) return resp(200, lista());
    if (u.includes("/lida")) return resp(200, metodo === "POST" ? { ok: true } : { leituras: [] });
    const reacao = u.match(/\/mensagem\/([a-f0-9]{24})\/reacao$/);
    if (reacao) return resp(200, { mensagem: { ...st.msgs.find((m: any) => m.id === reacao[1]), reacoes: [{ emoji: body.emoji, quem: [EU] }] } });
    const uma = u.match(/\/mensagem\/([a-f0-9]{24})(\?para=(\w+))?$/);
    if (uma && metodo === "PATCH") return resp(200, { mensagem: { ...st.msgs.find((m: any) => m.id === uma[1]), texto: body.texto, editada: true } });
    if (uma && metodo === "DELETE") return resp(200, uma[3] === "todos" ? { ok: true, mensagem: { ...st.msgs.find((m: any) => m.id === uma[1]), texto: "", apagada: true } } : { ok: true });
    if (/\/mensagem$/.test(u) && metodo === "POST") {
      const alvo = st.msgs.find((m: any) => m.id === body.respondeA);
      return resp(200, { mensagem: { ...msg("9".repeat(24), EU, body.texto, 0), ...(alvo ? { respondeA: { id: alvo.id, autorNome: alvo.autorNome, texto: alvo.texto } } : {}) } });
    }
    if (/^\/api\/canal\/[a-f0-9]{24}/.test(u)) return resp(200, { eu: { id: EU, nome: "Eu", avatar: null }, mensagens: u.includes("desde=") ? [] : st.msgs });
    return resp(404, {});
  }));
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); });

const abrirGiulia = async () => {
  render(<Mensagens />);
  await screen.findAllByText("Giulia");
  const b = screen.getAllByText("Giulia").map((e) => e.closest("button")).find((x) => x?.closest("[data-lista-conversas]"))!;
  fireEvent.click(b);
  await screen.findByText("acho que bio");
};
const balao = (texto: string) => screen.getAllByText(texto).map((e) => e.closest("[data-msg-id]") as HTMLElement).find((b) => b && !b.querySelector("[data-citacao]")?.textContent?.includes(texto))!;
const abrirMenu = (texto: string) => {
  fireEvent.click(within(balao(texto)).getByRole("button", { name: "Ações da mensagem" }));
  return screen.getByRole("menu", { name: "Ações da mensagem" });
};
const campo = () => screen.getByRole("textbox", { name: "Mensagem" }) as HTMLTextAreaElement;

const RET = (o: { top: number; bottom: number; left: number; right: number }) => ({ ...o, x: o.left, y: o.top, width: o.right - o.left, height: o.bottom - o.top, toJSON() {} }) as DOMRect;
/** a área das mensagens vai de 100 a 500 na tela; a bolha da mensagem com o texto `alvo` fica em `bolha` */
const medidas = (alvo: string, bolha: { top: number; bottom: number; left: number; right: number }) => {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    if (this.hasAttribute("data-conversa-rolagem")) return RET({ top: 100, bottom: 500, left: 0, right: 800 });
    if (this.hasAttribute("data-balao") && this.closest("[data-msg-id]")?.textContent?.includes(alvo)) return RET(bolha);
    return RET({ top: 0, bottom: 0, left: 0, right: 0 });
  });
  vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockImplementation(function (this: HTMLElement) { return this.hasAttribute("data-menu-mensagem") ? 200 : 0; });
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (this: HTMLElement) { return this.hasAttribute("data-menu-mensagem") ? 248 : 0; });
};
afterEach(() => { vi.restoreAllMocks(); });

describe("#983 PR 2 · menu da mensagem flutuando", () => {
  it("o menu não fica dentro da conversa (não empurra as mensagens): flutua por cima, fixo na tela", async () => {
    await abrirGiulia();
    const menu = abrirMenu("qual é a prova de amanhã?");
    expect(menu.parentElement).toBe(document.body);
    expect(document.querySelector("[data-conversa-rolagem]")!.contains(menu)).toBe(false);
    expect(menu.className).toContain("fixed");
  });

  it("perto do fim da conversa, abre PARA CIMA e não passa do fim da área (nunca atrás do campo)", async () => {
    await abrirGiulia();
    medidas("acho que bio", { top: 440, bottom: 480, left: 500, right: 780 });
    const menu = abrirMenu("acho que bio");
    await waitFor(() => expect(menu.style.visibility).toBe("visible"));
    // embaixo não cabe (484 + 200 > 492): vai para cima da bolha
    expect(menu.style.top).toBe("236px");
    // a minha fica à direita: alinha pela direita da bolha
    expect(menu.style.left).toBe("532px");
    expect(parseInt(menu.style.top) + 200).toBeLessThanOrEqual(492);
  });

  it("no alto da conversa, abre embaixo da mensagem, alinhado à esquerda (a dos outros)", async () => {
    await abrirGiulia();
    medidas("qual é a prova de amanhã?", { top: 120, bottom: 160, left: 40, right: 300 });
    const menu = abrirMenu("qual é a prova de amanhã?");
    await waitFor(() => expect(menu.style.visibility).toBe("visible"));
    expect(menu.style.top).toBe("164px");
    expect(menu.style.left).toBe("40px");
  });

  it("rolar a conversa fecha o menu", async () => {
    await abrirGiulia();
    abrirMenu("qual é a prova de amanhã?");
    fireEvent.scroll(document.querySelector("[data-conversa-rolagem]")!);
    expect(screen.queryByRole("menu", { name: "Ações da mensagem" })).toBeNull();
  });
});

describe("#983 PR 2 · acabamentos", () => {
  it("A: a citação de uma mensagem minha mostra Você", async () => {
    st.msgs.push(msg("3".repeat(24), GI, "isso mesmo", 1, { respondeA: { id: M2, autorId: EU, autorNome: "Eu", texto: "acho que b…" } }));
    await abrirGiulia();
    const cit = balao("isso mesmo").querySelector("[data-citacao]") as HTMLElement;
    expect(cit.textContent).toContain("Você");
    expect(cit.textContent).not.toContain("Eu");
    expect(cit.getAttribute("aria-label")).toBe("Ir para a mensagem de Você");
  });

  it("B: Editar põe o cursor no fim do texto", async () => {
    await abrirGiulia();
    fireEvent.click(within(abrirMenu("acho que bio")).getByRole("menuitem", { name: /Editar/ }));
    await waitFor(() => expect(campo().value).toBe("acho que bio"));
    await waitFor(() => expect(document.activeElement).toBe(campo()));
    expect(campo().selectionStart).toBe("acho que bio".length);
    expect(campo().selectionEnd).toBe("acho que bio".length);
  });

  it("C: Copiar texto mostra Copiado; se o navegador não deixar, avisa", async () => {
    const escreve = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText: escreve }, configurable: true });
    await abrirGiulia();
    fireEvent.click(within(abrirMenu("acho que bio")).getByRole("menuitem", { name: /Copiar texto/ }));
    expect(await screen.findByRole("status")).toHaveProperty("textContent", expect.stringContaining("Copiado"));
    expect(escreve).toHaveBeenCalledWith("acho que bio");
    escreve.mockRejectedValueOnce(new Error("negado"));
    fireEvent.click(within(abrirMenu("acho que bio")).getByRole("menuitem", { name: /Copiar texto/ }));
    expect(await screen.findByText("Não deu para copiar. Selecione o texto e copie pelo teclado.")).toBeTruthy();
  });

  it("selo do dia: grudado no alto, some depois de parar de rolar (e volta ao rolar)", async () => {
    await abrirGiulia();
    const lista = document.querySelector("[data-conversa-rolagem]") as HTMLElement;
    Object.defineProperty(lista, "scrollTop", { value: 120, configurable: true });
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      if (this.hasAttribute("data-conversa-rolagem")) return RET({ top: 100, bottom: 500, left: 0, right: 800 });
      if (this.hasAttribute("data-dia")) return RET({ top: 108, bottom: 130, left: 0, right: 800 });
      return RET({ top: 0, bottom: 0, left: 0, right: 0 });
    });
    const dia = document.querySelector("[data-dia]") as HTMLElement;
    fireEvent.scroll(lista);
    expect(dia.dataset.escondido).toBe("");
    await waitFor(() => expect(dia.dataset.escondido).toBe("sim"), { timeout: 3000 });
    expect(dia.className).toContain("data-[escondido=sim]:opacity-0");
    fireEvent.scroll(lista);
    expect(dia.dataset.escondido).toBe("");
  });
});

describe("#983 PR 2 · achados do teste em produção (K e L)", () => {
  it("K: na lista, a última mensagem que é só figurinha aparece como Figurinha (não o código nem [Aura: adorei])", async () => {
    st.previa = ":aura-adorei:";
    render(<Mensagens />);
    const item = await screen.findByRole("button", { name: /Giulia/ });
    expect(item.textContent).toContain("Figurinha");
    expect(item.textContent).not.toContain("adorei");
  });

  it("L: o menu de uma figurinha não tem Copiar texto (o de uma mensagem com texto tem)", async () => {
    st.msgs.push(msg("4".repeat(24), EU, ":aura-adorei:", 1));
    await abrirGiulia();
    const solta = document.querySelector("[data-solta]")!.closest("[data-msg-id]") as HTMLElement;
    fireEvent.click(within(solta).getByRole("button", { name: "Ações da mensagem" }));
    const menu = screen.getByRole("menu", { name: "Ações da mensagem" });
    expect(within(menu).queryByRole("menuitem", { name: /Copiar texto/ })).toBeNull();
    expect(within(menu).queryByRole("menuitem", { name: /Editar/ })).toBeNull();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(within(abrirMenu("acho que bio")).getByRole("menuitem", { name: /Copiar texto/ })).toBeTruthy();
  });
});
