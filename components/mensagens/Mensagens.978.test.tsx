// @vitest-environment jsdom
/**
 * #978 PR 1 — experiência de conversa, só a tela:
 *   1. lendo lá em cima, a conversa não pula para o fim e aparece "↓ N novas";  2. rascunho por conversa;
 *   3. ler a conversa avisa a sidebar na hora;  4. "(N) " no título da aba;  5. avisos com fundo que somem sozinhos;
 *   6. botão de emoji.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, within, act, renderHook } from "@testing-library/react";

vi.mock("@/lib/ui/useIsMobile", () => ({ useIsMobile: () => false, QUERY_MOBILE: "", QUERY_CELULAR: "", QUERY_CELULAR_DEITADO: "" }));
vi.mock("@/components/study/ChatMarkdown", () => ({ default: ({ text }: any) => <div>{text}</div> }));
vi.mock("@/components/agents/AgentAvatar", () => ({ default: ({ nome }: any) => <span data-agent-avatar="" aria-hidden>{nome?.[0]}</span> }));
// Pusher de mentira que guarda os ouvintes, para o teste "mandar" uma mensagem ao vivo
const ouvintes: Record<string, (d: any) => void> = {};
vi.mock("pusher-js", () => ({ default: class { subscribe() { return { bind(ev: string, fn: (d: any) => void) { ouvintes[ev] = fn; } }; } unsubscribe() {} disconnect() {} } }));

import Mensagens from "./Mensagens";
import Aviso, { AVISO_SOME_MS } from "./Aviso";
import Conversa, { textoNovasAbaixo } from "./Conversa";
import { EV_MENSAGEM } from "@/lib/canal/wire";
import { EV_MENSAGENS_LIDAS, useMensagensResumo } from "@/lib/mensagens/useMensagensResumo";
import { lerRascunho, guardarRascunho, lerTodosRascunhos } from "@/lib/mensagens/rascunho";
import { tituloComContagem, useTituloComNaoLidas } from "@/lib/mensagens/tituloAba";

const EU = "a".repeat(24), GI = "b".repeat(24), AN = "c".repeat(24);
const CANAL_GI = "f".repeat(24), CANAL_AN = "d".repeat(24);
const em = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
const msg = (id: string, autorId: string, texto: string, min: number) => ({ id, canalId: CANAL_GI, autorTipo: "humano", autorId, texto, mencoes: [], createdAt: em(min), autorNome: autorId === EU ? "Eu" : "Giulia", autorAvatar: null });

const st: any = {};
const resp = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });
const lista = () => ({
  agentes: [{ id: null, tipo: "agente", chave: "aura", titulo: "Aura", avatar: null, ultima: null, naoLidas: 0, papel: "Estudos" }],
  conversas: [
    { id: CANAL_GI, tipo: "pessoa", chave: GI, titulo: "Giulia", avatar: null, ultima: { texto: "oi", em: em(1), autorNome: "Giulia" }, naoLidas: 0, vistoEm: em(0) },
    { id: CANAL_AN, tipo: "pessoa", chave: AN, titulo: "Andressa", avatar: null, ultima: { texto: "tchau", em: em(5), autorNome: "Você" }, naoLidas: 0, vistoEm: em(90) },
  ],
});

beforeEach(() => {
  sessionStorage.clear(); localStorage.clear();
  for (const k of Object.keys(ouvintes)) delete ouvintes[k];
  Object.assign(st, { msgs: {}, lidas: 0, fixar: null as null | { status: number; body: unknown } });
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u === "/api/mensagens/fixar") return st.fixar ? resp(st.fixar.status, st.fixar.body) : resp(200, { ok: true });
    if (u === "/api/mensagens/pessoa") return resp(200, { pessoas: [] });
    if (u.startsWith("/api/mensagens")) return resp(200, lista());
    const enviar = u.match(/^\/api\/canal\/([a-f0-9]{24})\/mensagem$/);
    if (enviar && init?.method === "POST") {
      const b = JSON.parse(String(init.body));
      return resp(200, { mensagem: { id: `m${Date.now()}`, canalId: enviar[1], autorTipo: "humano", autorId: EU, texto: b.texto, mencoes: [], createdAt: new Date().toISOString(), autorNome: "Eu", autorAvatar: null } });
    }
    if (u.includes("/lida")) { if (init?.method === "POST") st.lidas++; return resp(200, init?.method === "POST" ? { ok: true } : { leituras: [] }); }
    const c = u.match(/^\/api\/canal\/([a-f0-9]{24})/);
    if (c) return resp(200, { eu: { id: EU, nome: "Eu", avatar: null }, mensagens: u.includes("desde=") ? [] : st.msgs[c[1]] ?? [] });
    return resp(404, {});
  }));
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.useRealTimers(); });

const achaLinha = async (nome: string) => {
  await screen.findAllByText(nome);
  const b = screen.getAllByText(nome).map((e) => e.closest("button")).find((x) => x && x.closest("[data-lista-conversas]") && !x.closest("[data-fileira-agentes]"));
  if (!b) throw new Error("sem linha: " + nome);
  return b;
};
const campo = () => screen.getByRole("textbox", { name: "Mensagem" }) as HTMLTextAreaElement;
/** faz a conversa "estar lendo lá em cima": 2000px de conteúdo, 400 à vista, no topo */
const rolarParaCima = (el: HTMLElement) => {
  Object.defineProperty(el, "scrollHeight", { configurable: true, value: 2000 });
  Object.defineProperty(el, "clientHeight", { configurable: true, value: 400 });
  Object.defineProperty(el, "scrollTop", { configurable: true, writable: true, value: 0 });
  fireEvent.scroll(el);
};

describe("#978 · 1. lendo lá em cima, a conversa não pula para o fim", () => {
  it("mensagem nova com a pessoa lá em cima: fica onde está e aparece '1 nova'; o botão leva ao fim", async () => {
    vi.stubEnv("NEXT_PUBLIC_PUSHER_KEY", "k"); vi.stubEnv("NEXT_PUBLIC_PUSHER_CLUSTER", "sa1");
    st.msgs[CANAL_GI] = [msg("m1", GI, "primeira", 30), msg("m2", EU, "segunda", 20)];
    render(<Mensagens />);
    fireEvent.click(await achaLinha("Giulia"));
    await screen.findByText("segunda");
    await waitFor(() => expect(ouvintes[EV_MENSAGEM]).toBeTypeOf("function"));
    const rolagem = document.querySelector("[data-conversa-rolagem]") as HTMLElement;
    rolarParaCima(rolagem);
    const botao = await screen.findByRole("button", { name: "Ir para o fim" });
    expect(botao.textContent).not.toMatch(/nova/);
    const rolou = vi.mocked(Element.prototype.scrollIntoView);
    rolou.mockClear();
    act(() => { ouvintes[EV_MENSAGEM](msg("m3", GI, "chegou agora", 0)); });
    await screen.findByText("chegou agora");
    expect(rolou).not.toHaveBeenCalled();
    const comNovas = await screen.findByRole("button", { name: "Ir para o fim: 1 nova" });
    fireEvent.click(comNovas);
    expect(rolou).toHaveBeenCalledWith({ block: "end", behavior: "smooth" });
    expect(screen.queryByRole("button", { name: /Ir para o fim/ })).toBeNull();
  });

  it("no fim, mensagem nova rola sozinha (como antes) e não aparece botão", async () => {
    vi.stubEnv("NEXT_PUBLIC_PUSHER_KEY", "k"); vi.stubEnv("NEXT_PUBLIC_PUSHER_CLUSTER", "sa1");
    st.msgs[CANAL_GI] = [msg("m1", GI, "primeira", 30)];
    render(<Mensagens />);
    fireEvent.click(await achaLinha("Giulia"));
    await screen.findByText("primeira");
    await waitFor(() => expect(ouvintes[EV_MENSAGEM]).toBeTypeOf("function"));
    const rolou = vi.mocked(Element.prototype.scrollIntoView);
    rolou.mockClear();
    act(() => { ouvintes[EV_MENSAGEM](msg("m2", GI, "outra", 0)); });
    await screen.findByText("outra");
    expect(rolou).toHaveBeenCalledWith({ block: "end" });
    expect(screen.queryByRole("button", { name: /Ir para o fim/ })).toBeNull();
  });

  it("textoNovasAbaixo: singular, plural e teto", () => {
    expect(textoNovasAbaixo(1)).toBe("1 nova");
    expect(textoNovasAbaixo(3)).toBe("3 novas");
    expect(textoNovasAbaixo(150)).toBe("99+ novas");
  });
});

describe("#978 · 2. rascunho por conversa", () => {
  it("o meio escrito volta ao abrir de novo, aparece na lista como 'Rascunho:' e some ao enviar", async () => {
    render(<Mensagens />);
    fireEvent.click(await achaLinha("Giulia"));
    await waitFor(() => expect(campo()).toBeTruthy());
    fireEvent.change(campo(), { target: { value: "meio escrito" } });
    fireEvent.click(await achaLinha("Andressa"));
    await waitFor(() => expect(campo().value).toBe(""));
    const gi = await achaLinha("Giulia");
    await waitFor(() => expect(within(gi).getByText("Rascunho:")).toBeTruthy());
    expect(gi.querySelector("[data-previa]")!.textContent).toBe("Rascunho: meio escrito");
    fireEvent.click(gi);
    await waitFor(() => expect(campo().value).toBe("meio escrito"));
    // na conversa aberta, a lista mostra a prévia de sempre (o rascunho está à vista no campo)
    expect(gi.querySelector("[data-rascunho]")).toBeNull();
    await waitFor(() => expect(screen.getByRole("button", { name: "Enviar" })).not.toHaveProperty("disabled", true));
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(lerRascunho(CANAL_GI)).toBe(""));
  });

  it("guardar, ler e apagar (só espaço apaga)", () => {
    guardarRascunho("c1", "oi ");
    guardarRascunho("c2", "  ");
    expect(lerRascunho("c1")).toBe("oi ");
    expect([...lerTodosRascunhos()]).toEqual([["c1", "oi"]]);
    guardarRascunho("c1", "");
    expect(lerRascunho("c1")).toBe("");
  });
});

describe("#978 · 3. ler a conversa avisa a sidebar na hora", () => {
  it("depois do POST /lida, a tela avisa (zaeon:mensagens-lidas)", async () => {
    const avisos = vi.fn();
    window.addEventListener(EV_MENSAGENS_LIDAS, avisos);
    st.msgs[CANAL_GI] = [msg("m1", GI, "oi", 1)];
    render(<Mensagens />);
    fireEvent.click(await achaLinha("Giulia"));
    await waitFor(() => expect(st.lidas).toBe(1), { timeout: 4000 });
    await waitFor(() => expect(avisos).toHaveBeenCalledTimes(1));
    window.removeEventListener(EV_MENSAGENS_LIDAS, avisos);
  });

  it("o selo da sidebar pergunta de novo quando recebe o aviso", async () => {
    let n = 2;
    const f = vi.fn(async () => resp(200, { ligado: true, naoLidas: n }));
    vi.stubGlobal("fetch", f);
    const { result } = renderHook(() => useMensagensResumo());
    await waitFor(() => expect(result.current.naoLidas).toBe(2));
    n = 0;
    act(() => { window.dispatchEvent(new Event(EV_MENSAGENS_LIDAS)); });
    await waitFor(() => expect(result.current.naoLidas).toBe(0));
    expect(f).toHaveBeenCalledTimes(2);
  });
});

describe("#978 · 4. não lidas no título da aba", () => {
  it("põe, troca e tira a contagem", () => {
    expect(tituloComContagem("Zaeon | Projetos", 2)).toBe("(2) Zaeon | Projetos");
    expect(tituloComContagem("(2) Zaeon | Projetos", 5)).toBe("(5) Zaeon | Projetos");
    expect(tituloComContagem("(99+) Zaeon", 0)).toBe("Zaeon");
    expect(tituloComContagem("Zaeon", 150)).toBe("(99+) Zaeon");
  });

  it("o hook muda o título da página e volta ao normal ao sair", () => {
    document.title = "Zaeon";
    const { rerender, unmount } = renderHook(({ n }) => useTituloComNaoLidas(n), { initialProps: { n: 3 } });
    expect(document.title).toBe("(3) Zaeon");
    rerender({ n: 0 });
    expect(document.title).toBe("Zaeon");
    rerender({ n: 1 });
    unmount();
    expect(document.title).toBe("Zaeon");
  });
});

describe("#978 · 5. avisos com fundo que somem sozinhos", () => {
  it("limite de fixadas: o aviso tem fundo, fica acima da caixa de mensagem e fecha no X", async () => {
    st.fixar = { status: 409, body: { error: "Você já fixou 5 conversas. Desafixe uma para fixar esta." } };
    render(<Mensagens />);
    fireEvent.click(await achaLinha("Andressa"));
    fireEvent.click(await screen.findByRole("button", { name: "Mais opções" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Fixar conversa/ }));
    const aviso = await screen.findByRole("alert");
    expect(aviso.textContent).toContain("Você já fixou 5 conversas");
    expect(aviso.hasAttribute("data-aviso")).toBe(true);
    expect(aviso.className).toContain("bg-rose-50");
    expect(aviso.parentElement!.className).toContain("bottom-[84px]");
    fireEvent.click(within(aviso).getByRole("button", { name: "Fechar o aviso" }));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("some sozinho depois de alguns segundos; o 'fixo' não some e não tem X", () => {
    vi.useFakeTimers();
    const fechou = vi.fn();
    const { rerender } = render(<Aviso texto="deu ruim" onFechar={fechou} />);
    act(() => { vi.advanceTimersByTime(AVISO_SOME_MS - 1); });
    expect(fechou).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(1); });
    expect(fechou).toHaveBeenCalledTimes(1);
    rerender(<Aviso texto="não abriu" onFechar={fechou} fixo />);
    act(() => { vi.advanceTimersByTime(AVISO_SOME_MS * 3); });
    expect(fechou).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "Fechar o aviso" })).toBeNull();
  });
});

describe("#978 · 6. emoji na caixa de mensagem", () => {
  it("o botão abre os emojis, o escolhido entra no campo e o Esc fecha", async () => {
    render(<Mensagens />);
    fireEvent.click(await achaLinha("Giulia"));
    await waitFor(() => expect(campo()).toBeTruthy());
    fireEvent.change(campo(), { target: { value: "bom dia " } });
    fireEvent.click(screen.getByRole("button", { name: "Emojis" }));
    const janela = screen.getByRole("dialog", { name: "Emojis" });
    expect(within(janela).getAllByRole("button").length).toBe(24);
    fireEvent.click(within(janela).getByRole("button", { name: "Pôr 👍" }));
    expect(campo().value).toBe("bom dia 👍");
    expect(lerRascunho(CANAL_GI)).toBe("bom dia 👍");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Emojis" })).toBeNull();
  });

  it("na janelinha da Sala de Estudos (320px) não tem o botão, para o campo não ficar estreito demais", async () => {
    render(<Conversa item={{ ...lista().conversas[0], id: CANAL_GI } as any} semCabecalho onLida={() => {}} onMudou={() => {}} />);
    await waitFor(() => expect(campo()).toBeTruthy());
    expect(screen.queryByRole("button", { name: "Emojis" })).toBeNull();
    expect(screen.getByRole("button", { name: "Anexar PDF" })).toBeTruthy();
  });
});
