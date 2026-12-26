// @vitest-environment jsdom
/**
 * #978 PR 2 — 7. responder;  8. reações;  9. editar e apagar;  10. arquivar e apagar a conversa (a tela).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, within, act } from "@testing-library/react";

vi.mock("@/lib/ui/useIsMobile", () => ({ useIsMobile: () => false, QUERY_MOBILE: "", QUERY_CELULAR: "", QUERY_CELULAR_DEITADO: "" }));
vi.mock("@/components/study/ChatMarkdown", () => ({ default: ({ text }: any) => <div>{text}</div> }));
vi.mock("@/components/agents/AgentAvatar", () => ({ default: ({ nome }: any) => <span data-agent-avatar="" aria-hidden>{nome?.[0]}</span> }));
const ouvintes: Record<string, (d: any) => void> = {};
vi.mock("pusher-js", () => ({ default: class { subscribe() { return { bind(ev: string, fn: (d: any) => void) { ouvintes[ev] = fn; } }; } unsubscribe() {} disconnect() {} } }));

import Mensagens from "./Mensagens";
import { SEGURAR_MS } from "./Bolha";

const EU = "a".repeat(24), GI = "b".repeat(24);
const CANAL_GI = "f".repeat(24);
const M1 = "1".repeat(24), M2 = "2".repeat(24);
const em = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
const msg = (id: string, autorId: string, texto: string, min: number, o: object = {}) => ({ id, canalId: CANAL_GI, autorTipo: "humano", autorId, texto, mencoes: [], createdAt: em(min), autorNome: autorId === EU ? "Eu" : "Giulia", autorAvatar: null, ...o });

const st: any = {};
const resp = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });
const lista = () => ({
  agentes: [],
  conversas: st.arquivada ? [] : [{ id: CANAL_GI, tipo: "pessoa", chave: GI, titulo: "Giulia", avatar: null, ultima: { texto: "oi", em: em(1), autorNome: "Giulia" }, naoLidas: 0, vistoEm: em(0) }],
  arquivadas: st.arquivada ? [{ id: CANAL_GI, tipo: "pessoa", chave: GI, titulo: "Giulia", avatar: null, ultima: { texto: "oi", em: em(1), autorNome: "Giulia" }, naoLidas: 0, arquivada: true }] : [],
});

beforeEach(() => {
  sessionStorage.clear(); localStorage.clear();
  for (const k of Object.keys(ouvintes)) delete ouvintes[k];
  Object.assign(st, { chamadas: [], falha: null as null | string, arquivada: false, msgs: [msg(M1, GI, "qual é a prova de amanhã?", 3), msg(M2, EU, "acho que bio", 2)] });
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

describe("#978 PR 2 · 7. responder", () => {
  it("Responder mostra o aviso em cima do campo; ao enviar, vai respondeA e o trecho aparece no balão (otimista)", async () => {
    await abrirGiulia();
    fireEvent.click(within(abrirMenu("qual é a prova de amanhã?")).getByRole("menuitem", { name: /Responder/ }));
    expect(screen.getByText("Respondendo a Giulia")).toBeTruthy();
    fireEvent.change(campo(), { target: { value: "é a de bio" } });
    fireEvent.keyDown(campo(), { key: "Enter" });
    await waitFor(() => expect(st.chamadas.find(([, u]: any) => /\/mensagem$/.test(u))?.[2]).toEqual({ texto: "é a de bio", respondeA: M1 }));
    const nova = balao("é a de bio");
    expect(within(nova).getByRole("button", { name: "Ir para a mensagem de Giulia" })).toBeTruthy();
    expect(screen.queryByText("Respondendo a Giulia")).toBeNull();
  });
  it("o X (ou Esc) desiste da resposta; tocar no trecho leva até a original", async () => {
    st.msgs.push(msg("3".repeat(24), EU, "sim", 1, { respondeA: { id: M1, autorNome: "Giulia", texto: "qual é a prova de amanhã?" } }));
    await abrirGiulia();
    fireEvent.click(within(abrirMenu("acho que bio")).getByRole("menuitem", { name: /Responder/ }));
    expect(screen.getByText("Respondendo a você")).toBeTruthy();
    fireEvent.keyDown(campo(), { key: "Escape" });
    expect(screen.queryByText("Respondendo a você")).toBeNull();
    const scroll = vi.mocked(Element.prototype.scrollIntoView); scroll.mockClear();
    fireEvent.click(within(balao("sim")).getByRole("button", { name: "Ir para a mensagem de Giulia" }));
    expect(scroll).toHaveBeenCalled();
    expect(scroll.mock.contexts.at(-1)).toBe(balao("qual é a prova de amanhã?"));
  });
});

describe("#978 PR 2 · 8. reações", () => {
  it("reagir pelo menu: o chip aparece na hora e o servidor recebe o emoji", async () => {
    await abrirGiulia();
    fireEvent.click(within(abrirMenu("qual é a prova de amanhã?")).getByRole("button", { name: "Reagir com 👍" }));
    expect(within(balao("qual é a prova de amanhã?").parentElement!.parentElement!).getByRole("button", { name: /👍 1, você reagiu/ })).toBeTruthy();
    await waitFor(() => expect(st.chamadas).toContainEqual(["POST", `/api/canal/${CANAL_GI}/mensagem/${M1}/reacao`, { emoji: "👍", ligar: true }]));
  });
  it("reação de outra pessoa chega ao vivo (mensagem-mudou) e troca a mensagem no lugar", async () => {
    vi.stubEnv("NEXT_PUBLIC_PUSHER_KEY", "k"); vi.stubEnv("NEXT_PUBLIC_PUSHER_CLUSTER", "c");
    await abrirGiulia();
    await waitFor(() => expect(ouvintes["mensagem-mudou"]).toBeTruthy());
    act(() => ouvintes["mensagem-mudou"]({ ...st.msgs[1], reacoes: [{ emoji: "❤️", quem: [GI] }] }));
    expect(screen.getByRole("button", { name: "❤️ 1" })).toBeTruthy();
    vi.unstubAllEnvs();
  });
  it("se o servidor recusar, a reação volta atrás e avisa", async () => {
    st.falha = "/reacao";
    await abrirGiulia();
    fireEvent.click(within(abrirMenu("qual é a prova de amanhã?")).getByRole("button", { name: "Reagir com 😂" }));
    await screen.findByText(/falhou/);
    expect(screen.queryByRole("button", { name: /😂 1/ })).toBeNull();
  });
});

describe("#978 PR 2 · 9. editar e apagar", () => {
  it("Editar só aparece na minha; o campo vem com o texto, salva com PATCH e o balão fica 'editada'", async () => {
    await abrirGiulia();
    expect(within(abrirMenu("qual é a prova de amanhã?")).queryByRole("menuitem", { name: /Editar/ })).toBeNull();
    fireEvent.click(within(abrirMenu("acho que bio")).getByRole("menuitem", { name: /Editar/ }));
    expect(campo().value).toBe("acho que bio");
    expect(screen.getByText("Editando mensagem")).toBeTruthy();
    fireEvent.change(campo(), { target: { value: "é bio sim" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar a edição" }));
    await waitFor(() => expect(st.chamadas).toContainEqual(["PATCH", `/api/canal/${CANAL_GI}/mensagem/${M2}`, { texto: "é bio sim" }]));
    expect(within(balao("é bio sim")).getByText("editada")).toBeTruthy();
    expect(campo().value).toBe("");
  });
  it("cancelar a edição devolve o que eu estava escrevendo antes (e não vira rascunho)", async () => {
    await abrirGiulia();
    fireEvent.change(campo(), { target: { value: "meu rascunho" } });
    fireEvent.click(within(abrirMenu("acho que bio")).getByRole("menuitem", { name: /Editar/ }));
    fireEvent.change(campo(), { target: { value: "outra coisa" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancelar a edição" }));
    expect(campo().value).toBe("meu rascunho");
  });
  it("Apagar pergunta; 'para todos' só na minha; vira 'Mensagem apagada'", async () => {
    await abrirGiulia();
    fireEvent.click(within(abrirMenu("qual é a prova de amanhã?")).getByRole("menuitem", { name: /^Apagar$/ }));
    expect(screen.queryByRole("menuitem", { name: /Apagar para todos/ })).toBeNull();
    fireEvent.click(screen.getByRole("menuitem", { name: /Cancelar/ }));
    fireEvent.click(within(abrirMenu("acho que bio")).getByRole("menuitem", { name: /^Apagar$/ }));
    expect(screen.getByText("Apagar mensagem?")).toBeTruthy();
    fireEvent.click(screen.getByRole("menuitem", { name: /Apagar para todos/ }));
    await waitFor(() => expect(st.chamadas).toContainEqual(["DELETE", `/api/canal/${CANAL_GI}/mensagem/${M2}?para=todos`, null]));
    expect(screen.queryByText("acho que bio")).toBeNull();
    expect(screen.getByText("Mensagem apagada")).toBeTruthy();
  });
  it("apagar para mim tira da tela", async () => {
    await abrirGiulia();
    fireEvent.click(within(abrirMenu("qual é a prova de amanhã?")).getByRole("menuitem", { name: /^Apagar$/ }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Apagar para mim/ }));
    await waitFor(() => expect(screen.queryByText("qual é a prova de amanhã?")).toBeNull());
    expect(st.chamadas).toContainEqual(["DELETE", `/api/canal/${CANAL_GI}/mensagem/${M1}?para=mim`, null]);
  });
  it("no celular: segurar a mensagem abre o menu", async () => {
    await abrirGiulia();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const bolha = balao("qual é a prova de amanhã?").querySelector("[class*=rounded-2xl]")!;
    fireEvent.touchStart(bolha);
    act(() => { vi.advanceTimersByTime(SEGURAR_MS + 10); });
    expect(screen.getByRole("menu", { name: "Ações da mensagem" })).toBeTruthy();
  });
});

describe("#978 PR 2 · 10. arquivar e apagar a conversa", () => {
  const menuTopo = () => fireEvent.click(screen.getByRole("button", { name: "Mais opções" }));
  it("Arquivar tira a conversa de 'Conversas' e põe em 'Arquivadas (1)' (fechada); Desarquivar volta", async () => {
    await abrirGiulia();
    menuTopo();
    fireEvent.click(screen.getByRole("menuitem", { name: /Arquivar conversa/ }));
    const sec = await screen.findByRole("region", { name: "Arquivadas" });
    expect(within(sec).getByRole("button", { name: /Arquivadas \(1\)/ })).toBeTruthy();
    expect(st.chamadas).toContainEqual(["POST", "/api/mensagens/arquivar", { canalId: CANAL_GI, arquivada: true }]);
    menuTopo();
    fireEvent.click(screen.getByRole("menuitem", { name: /Desarquivar/ }));
    await waitFor(() => expect(screen.queryByRole("region", { name: "Arquivadas" })).toBeNull());
  });
  it("Apagar conversa pergunta antes; confirmando, fecha a conversa e ela some da lista", async () => {
    await abrirGiulia();
    menuTopo();
    fireEvent.click(screen.getByRole("menuitem", { name: /Apagar conversa/ }));
    expect(screen.getByText(/Some só para você/)).toBeTruthy();
    expect(st.chamadas.some(([, u]: any) => u === "/api/mensagens/apagar")).toBe(false);
    fireEvent.click(screen.getByRole("menuitem", { name: /^Apagar$/ }));
    await waitFor(() => expect(st.chamadas).toContainEqual(["POST", "/api/mensagens/apagar", { canalId: CANAL_GI }]));
    await waitFor(() => expect(screen.queryByText("acho que bio")).toBeNull());
  });
});
