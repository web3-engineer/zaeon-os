// @vitest-environment jsdom
/**
 * #986 — os defeitos das Mensagens achados no teste em produção da #983 PR 2: segurar no celular (Q e R), a setinha para
 * o leitor de tela (Y), a citação de figurinha (N), o limite de 4.000 caracteres (V), "Tentar de novo" (W) e o selo do
 * dia que sumia nunca (P).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, within, act } from "@testing-library/react";
import { SEGURAR_MS } from "./Bolha";
import { MAX_TEXTO_MENSAGEM, textoLimite } from "@/lib/mensagens/acoes";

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
const M3 = "3".repeat(24);
const POST_MSG = `${CANAL_GI}/mensagem`;
const posts = () => st.chamadas.filter((c: any[]) => c[0] === "POST" && /\/mensagem$/.test(c[1]));
const esperar = (ms: number) => act(() => new Promise((r) => setTimeout(r, ms)));

describe("#986 · segurar a mensagem no celular (Q e R) e a setinha (Y)", () => {
  it("R: o segurar abre o menu e o contextmenu do Android logo depois NÃO fecha", async () => {
    await abrirGiulia();
    const bolha = balao("qual é a prova de amanhã?").querySelector("[data-balao] .rounded-2xl") as HTMLElement;
    fireEvent.touchStart(bolha);
    await esperar(SEGURAR_MS + 60);
    expect(screen.getByRole("menu", { name: "Ações da mensagem" })).toBeTruthy();
    fireEvent.touchEnd(bolha);
    fireEvent.contextMenu(bolha);
    expect(screen.getByRole("menu", { name: "Ações da mensagem" })).toBeTruthy();
    fireEvent.contextMenu(bolha);
    expect(screen.getByRole("menu", { name: "Ações da mensagem" })).toBeTruthy();
  });

  it("R: a setinha continua abrindo e fechando (liga/desliga)", async () => {
    await abrirGiulia();
    abrirMenu("acho que bio");
    fireEvent.click(within(balao("acho que bio")).getByRole("button", { name: "Ações da mensagem" }));
    expect(screen.queryByRole("menu", { name: "Ações da mensagem" })).toBeNull();
  });

  it("Q: no toque, o texto não é selecionado (select-none só em tela de toque) e a seleção começada é limpa", async () => {
    await abrirGiulia();
    const bolha = balao("acho que bio").querySelector("[data-balao] .rounded-2xl") as HTMLElement;
    expect(bolha.className).toContain("select-text");
    expect(bolha.className).toContain("[@media(hover:none)]:select-none");
    const limpar = vi.fn();
    vi.spyOn(window, "getSelection").mockReturnValue({ removeAllRanges: limpar } as unknown as Selection);
    fireEvent.contextMenu(bolha);
    expect(limpar).toHaveBeenCalled();
  });

  it("Y: no celular a setinha some da tela, mas o leitor de tela ainda acha (sr-only, não hidden)", async () => {
    await abrirGiulia();
    const b = within(balao("acho que bio")).getByRole("button", { name: "Ações da mensagem" });
    expect(b.className).toContain("[@media(hover:none)]:sr-only");
    expect(b.className).not.toContain("[@media(hover:none)]:hidden");
  });
});

describe("#986 · citação de figurinha (N)", () => {
  it("citou uma figurinha → a miniatura grande e a palavra Figurinha", async () => {
    st.msgs.push(msg(M3, EU, "gostei dessa", 1, { respondeA: { id: M1, autorId: GI, autorNome: "Giulia", texto: ":aura-adorei:" } }));
    await abrirGiulia();
    const cit = await waitFor(() => document.querySelector("[data-citacao-figurinha]") as HTMLElement);
    expect(cit.textContent).toContain("Figurinha");
    expect(cit.textContent).not.toContain(":aura-adorei:");
  });
});

describe("#986 · limite de caracteres (V)", () => {
  it("perto do limite aparece o contador; acima, o Enviar trava, o aviso aparece e o texto FICA no campo", async () => {
    await abrirGiulia();
    fireEvent.change(campo(), { target: { value: "a".repeat(3400) } });
    expect(document.querySelector("[data-contador]")).toBeNull();
    fireEvent.change(campo(), { target: { value: "a".repeat(3600) } });
    expect(document.querySelector("[data-contador]")!.textContent).toBe("3.600/4.000");
    const longo = "a".repeat(MAX_TEXTO_MENSAGEM + 1);
    fireEvent.change(campo(), { target: { value: longo } });
    expect((screen.getByRole("button", { name: "Enviar" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.keyDown(campo(), { key: "Enter" });
    expect(await screen.findByText(textoLimite())).toBeTruthy();
    expect(campo().value).toBe(longo);
    expect(posts()).toHaveLength(0);
  });
});

describe("#986 · mensagem que falhou (W)", () => {
  it("falhou → 'Não enviada' com Tentar de novo; tentou e deu certo → some o aviso", async () => {
    await abrirGiulia();
    st.falha = POST_MSG;
    fireEvent.change(campo(), { target: { value: "vai falhar" } });
    fireEvent.keyDown(campo(), { key: "Enter" });
    const aviso = await screen.findByRole("group", { name: "Mensagem não enviada" });
    st.falha = null;
    fireEvent.click(within(aviso).getByRole("button", { name: "Tentar de novo" }));
    await waitFor(() => expect(screen.queryByRole("group", { name: "Mensagem não enviada" })).toBeNull());
    expect(posts().map((c: any[]) => c[2].texto)).toEqual(["vai falhar", "vai falhar"]);
  });

  it("Tentar de novo manda com a mesma resposta; Descartar tira a mensagem da conversa", async () => {
    await abrirGiulia();
    st.falha = POST_MSG;
    fireEvent.click(within(abrirMenu("qual é a prova de amanhã?")).getByRole("menuitem", { name: /Responder/ }));
    fireEvent.change(campo(), { target: { value: "respondendo" } });
    fireEvent.keyDown(campo(), { key: "Enter" });
    let aviso = await screen.findByRole("group", { name: "Mensagem não enviada" });
    fireEvent.click(within(aviso).getByRole("button", { name: "Tentar de novo" }));
    aviso = await screen.findByRole("group", { name: "Mensagem não enviada" });
    expect(posts().map((c: any[]) => c[2].respondeA)).toEqual([M1, M1]);
    fireEvent.click(within(aviso).getByRole("button", { name: "Descartar" }));
    await waitFor(() => expect(screen.queryByText("respondendo")).toBeNull());
  });
});

describe("#986 · selo do dia (P)", () => {
  it("gruda a 16px do topo (top + espaço interno da lista) e some ao parar — antes o limite de 9px nunca batia", async () => {
    await abrirGiulia();
    const lista = document.querySelector("[data-conversa-rolagem]") as HTMLElement;
    lista.style.paddingTop = "8px";
    const dia = document.querySelector("[data-dia]") as HTMLElement;
    dia.style.top = "8px";
    Object.defineProperty(lista, "scrollTop", { value: 120, configurable: true });
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      if (this.hasAttribute("data-conversa-rolagem")) return RET({ top: 100, bottom: 500, left: 0, right: 800 });
      if (this.hasAttribute("data-dia")) return RET({ top: 116, bottom: 138, left: 0, right: 800 });
      return RET({ top: 0, bottom: 0, left: 0, right: 0 });
    });
    fireEvent.scroll(lista);
    expect(dia.dataset.escondido).toBe("");
    await waitFor(() => expect(dia.dataset.escondido).toBe("sim"), { timeout: 3000 });
  });

  it("um selo no meio da tela (não grudado) não some", async () => {
    await abrirGiulia();
    const lista = document.querySelector("[data-conversa-rolagem]") as HTMLElement;
    Object.defineProperty(lista, "scrollTop", { value: 120, configurable: true });
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      if (this.hasAttribute("data-conversa-rolagem")) return RET({ top: 100, bottom: 500, left: 0, right: 800 });
      if (this.hasAttribute("data-dia")) return RET({ top: 300, bottom: 322, left: 0, right: 800 });
      return RET({ top: 0, bottom: 0, left: 0, right: 0 });
    });
    const dia = document.querySelector("[data-dia]") as HTMLElement;
    fireEvent.scroll(lista);
    await esperar(1700);
    expect(dia.dataset.escondido).toBe("");
  });
});
