// @vitest-environment jsdom
/**
 * #981 — as figurinhas dos agentes: na janelinha do 🙂, no texto, no trecho respondido, nas reações, na prévia e no copiar.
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

describe("#981 · figurinhas dos agentes", () => {
  it("a janelinha do 🙂 tem as abas Emojis e Agentes; escolher uma figurinha põe o código onde está o cursor", async () => {
    await abrirGiulia();
    fireEvent.change(campo(), { target: { value: "passei " } });
    campo().setSelectionRange(7, 7);
    fireEvent.click(screen.getByRole("button", { name: "Emojis" }));
    const janela = screen.getByRole("dialog", { name: "Emojis" });
    expect(within(janela).getByRole("tab", { name: "Emojis", selected: true })).toBeTruthy();
    fireEvent.click(within(janela).getByRole("tab", { name: "Agentes" }));
    const figs = within(janela).getByRole("tabpanel", { name: "Figurinhas dos agentes" });
    expect(within(figs).getAllByRole("button")).toHaveLength(21);
    expect(within(figs).getByRole("group", { name: "Zaeon" }).querySelectorAll("button")).toHaveLength(5);
    fireEvent.click(within(figs).getByRole("button", { name: "Pôr Aura: adorei" }));
    expect(campo().value).toBe("passei :aura-adorei:");
  });

  it("no balão, o código vira a figurinha do tamanho da letra; código desconhecido continua texto", async () => {
    st.msgs.push(msg("3".repeat(24), GI, "passei!! :aura-adorei: e :pizza:", 1));
    await abrirGiulia();
    const b = (await screen.findByAltText("Aura: adorei")).closest("[data-msg-id]") as HTMLElement;
    const img = within(b).getByAltText("Aura: adorei") as HTMLImageElement;
    expect(img.getAttribute("src")).toBe("/emojis/agentes/aura-adorei.webp");
    expect(img.getAttribute("width")).toBe("22");
    expect(img.getAttribute("loading")).toBe("lazy");
    expect(b.textContent).toContain("passei!! ");
    expect(b.textContent).toContain(" e :pizza:");
    expect(b.querySelector("[data-so-figurinhas]")).toBeNull();
  });

  it("mensagem só com figurinhas (até 3) fica grande", async () => {
    st.msgs.push(msg("3".repeat(24), GI, ":zaeon-brava: :teo-pensando:", 1));
    await abrirGiulia();
    const grande = (await screen.findByAltText("Zaeon: brava")) as HTMLImageElement;
    expect(grande.closest("[data-so-figurinhas]")).toBeTruthy();
    expect(grande.getAttribute("width")).toBe("64");
  });

  it("o trecho respondido mostra a figurinha pequena", async () => {
    st.msgs.push(msg("3".repeat(24), EU, "kkk", 1, { respondeA: { id: M1, autorNome: "Giulia", texto: ":nina-adorei: valeu" } }));
    await abrirGiulia();
    const cit = balao("kkk").querySelector("[data-citacao]") as HTMLElement;
    expect(within(cit).getByAltText("Nina: adorei").getAttribute("width")).toBe("16");
  });

  it("reagir com figurinha: o + do menu abre as 21; o chip mostra a figurinha e o servidor recebe o código", async () => {
    await abrirGiulia();
    const menu = abrirMenu("qual é a prova de amanhã?");
    expect(within(menu).queryByRole("group", { name: "Figurinhas dos agentes" })).toBeNull();
    fireEvent.click(within(menu).getByRole("button", { name: "Reagir com uma figurinha dos agentes" }));
    const grade = within(menu).getByRole("group", { name: "Figurinhas dos agentes" });
    expect(within(grade).getAllByRole("button")).toHaveLength(21);
    fireEvent.click(within(grade).getByRole("button", { name: "Reagir com Zaeon: brava" }));
    const chip = within(balao("qual é a prova de amanhã?").parentElement!.parentElement!).getByRole("button", { name: /Zaeon: brava 1, você reagiu/ });
    expect(within(chip).getByAltText("Zaeon: brava")).toBeTruthy();
    await waitFor(() => expect(st.chamadas).toContainEqual(["POST", `/api/canal/${CANAL_GI}/mensagem/${M1}/reacao`, { emoji: "zaeon-brava" }]));
  });

  it("prévia da lista e o Copiar texto mostram [Aura: adorei]", async () => {
    st.previa = ":aura-adorei: passei";
    const escreve = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText: escreve }, configurable: true });
    st.msgs.push(msg("3".repeat(24), GI, ":aura-adorei: passei", 1));
    await abrirGiulia();
    expect(document.querySelector("[data-lista-conversas] [data-previa]")?.textContent).toContain("[Aura: adorei] passei");
    const b = (await screen.findByAltText("Aura: adorei")).closest("[data-msg-id]") as HTMLElement;
    fireEvent.click(within(b).getByRole("button", { name: "Ações da mensagem" }));
    fireEvent.click(within(screen.getByRole("menu", { name: "Ações da mensagem" })).getByRole("menuitem", { name: /Copiar texto/ }));
    expect(escreve).toHaveBeenCalledWith("[Aura: adorei] passei");
  });
});
