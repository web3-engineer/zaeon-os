// @vitest-environment jsdom
/**
 * #983 PR 1 — os agentes saíram dos emojis e viraram figurinhas: a aba Figurinhas (tocou, enviou), a figurinha solta e
 * sem balão, o menu de reações sem o "+", e o que já foi mandado (reação com a cara de um agente) continuar certo.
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

describe("#983 · figurinhas dos agentes", () => {
  it("a janelinha do 🙂 tem Emojis e Figurinhas; tocar numa figurinha envia na hora e não mexe no que está escrito", async () => {
    await abrirGiulia();
    fireEvent.change(campo(), { target: { value: "rascunho meu" } });
    fireEvent.click(screen.getByRole("button", { name: "Emojis" }));
    const janela = screen.getByRole("dialog", { name: "Emojis" });
    expect(within(janela).getAllByRole("tab").map((t) => t.textContent)).toEqual(["Emojis", "Figurinhas"]);
    fireEvent.click(within(janela).getByRole("tab", { name: "Figurinhas" }));
    const figs = within(janela).getByRole("tabpanel", { name: "Figurinhas dos agentes" });
    expect(within(figs).getAllByRole("button")).toHaveLength(21);
    expect(within(figs).getByRole("group", { name: "Zaeon" }).querySelectorAll("button")).toHaveLength(5);
    // a arte grande na janelinha
    expect(within(figs).getByAltText("Aura: adorei").getAttribute("src")).toBe("/emojis/agentes/grande/aura-adorei.webp");
    fireEvent.click(within(figs).getByRole("button", { name: "Mandar a figurinha Aura: adorei" }));
    await waitFor(() => expect(st.chamadas).toContainEqual(["POST", `/api/canal/${CANAL_GI}/mensagem`, { texto: ":aura-adorei:" }]));
    expect(screen.queryByRole("dialog", { name: "Emojis" })).toBeNull();
    expect(campo().value).toBe("rascunho meu");
    // aparece solta, grande e sem balão, com a hora no canto
    const solta = (await screen.findAllByAltText("Aura: adorei")).map((i) => i.closest("[data-solta]")).find(Boolean) as HTMLElement;
    expect(solta).toBeTruthy();
    expect(solta.querySelector("img")!.className).toContain("w-[110px]");
    expect(solta.textContent).toMatch(/\d\d:\d\d/);
  });

  it("respondendo a uma mensagem, a figurinha vai como resposta", async () => {
    await abrirGiulia();
    fireEvent.click(within(abrirMenu("qual é a prova de amanhã?")).getByRole("menuitem", { name: /Responder/ }));
    fireEvent.click(screen.getByRole("button", { name: "Emojis" }));
    const janela = screen.getByRole("dialog", { name: "Emojis" });
    fireEvent.click(within(janela).getByRole("tab", { name: "Figurinhas" }));
    fireEvent.click(within(janela).getByRole("button", { name: "Mandar a figurinha Caio: não entendi" }));
    await waitFor(() => expect(st.chamadas).toContainEqual(["POST", `/api/canal/${CANAL_GI}/mensagem`, { texto: ":caio-nao-entendi:", respondeA: M1 }]));
    expect(screen.queryByText(/Respondendo a/)).toBeNull();
  });

  it("figurinha não se edita; o menu de reações não tem mais o +", async () => {
    st.msgs.push(msg("3".repeat(24), EU, ":zaeon-brava:", 1));
    await abrirGiulia();
    const b = (await screen.findByAltText("Zaeon: brava")).closest("[data-msg-id]") as HTMLElement;
    expect(b.querySelector("[data-solta]")).toBeTruthy();
    fireEvent.click(within(b).getByRole("button", { name: "Ações da mensagem" }));
    const menu = screen.getByRole("menu", { name: "Ações da mensagem" });
    expect(within(menu).queryByRole("menuitem", { name: /Editar/ })).toBeNull();
    expect(within(menu).getByRole("menuitem", { name: /Responder/ })).toBeTruthy();
    expect(within(within(menu).getByRole("group", { name: "Reagir" })).getAllByRole("button")).toHaveLength(5);
    expect(within(menu).queryByRole("button", { name: /figurinha dos agentes/ })).toBeNull();
  });

  it("a reação antiga com a cara de um agente continua no chip e pode ser tirada", async () => {
    st.msgs[0] = { ...st.msgs[0], reacoes: [{ emoji: "zaeon-adorei", quem: [EU, GI] }] };
    await abrirGiulia();
    const chip = await screen.findByRole("button", { name: /Zaeon: adorei 2, você reagiu/ });
    expect(within(chip).getByAltText("Zaeon: adorei").getAttribute("src")).toBe("/emojis/agentes/zaeon-adorei.webp");
    fireEvent.click(chip);
    await waitFor(() => expect(st.chamadas).toContainEqual(["POST", `/api/canal/${CANAL_GI}/mensagem/${M1}/reacao`, { emoji: "zaeon-adorei", ligar: false }]));
  });

  it("editando uma mensagem, a aba Figurinhas pede para terminar a edição", async () => {
    await abrirGiulia();
    fireEvent.click(within(abrirMenu("acho que bio")).getByRole("menuitem", { name: /Editar/ }));
    fireEvent.click(screen.getByRole("button", { name: "Emojis" }));
    const janela = screen.getByRole("dialog", { name: "Emojis" });
    fireEvent.click(within(janela).getByRole("tab", { name: "Figurinhas" }));
    expect(within(janela).getByText("Termine de editar a mensagem para mandar uma figurinha.")).toBeTruthy();
    expect(within(janela).queryByRole("button", { name: /Mandar a figurinha/ })).toBeNull();
  });
});
