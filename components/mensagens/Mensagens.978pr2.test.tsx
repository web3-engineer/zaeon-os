// @vitest-environment jsdom
/**
 * #978 PR 2 — 11. o alfinete da fixada não anda de lugar;  12. o "1" da barra lateral cai na hora (otimista).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, within, act, renderHook } from "@testing-library/react";

vi.mock("@/lib/ui/useIsMobile", () => ({ useIsMobile: () => false, QUERY_MOBILE: "", QUERY_CELULAR: "", QUERY_CELULAR_DEITADO: "" }));
vi.mock("@/components/study/ChatMarkdown", () => ({ default: ({ text }: any) => <div>{text}</div> }));
vi.mock("@/components/agents/AgentAvatar", () => ({ default: ({ nome }: any) => <span data-agent-avatar="" aria-hidden>{nome?.[0]}</span> }));
// Pusher de mentira que guarda os ouvintes, para o teste "mandar" uma mensagem ao vivo
const ouvintes: Record<string, (d: any) => void> = {};
const assinados: string[] = [];
vi.mock("pusher-js", () => ({ default: class { subscribe(c: string) { assinados.push(c); return { bind(ev: string, fn: (d: any) => void) { ouvintes[ev] = fn; } }; } unsubscribe() {} disconnect() {} } }));

import Mensagens from "./Mensagens";
import { EV_MENSAGENS_LIDAS, avisarQueLeu, useMensagensResumo } from "@/lib/mensagens/useMensagensResumo";
import { EV_CHEGOU, EV_CHEGOU_JANELA } from "@/lib/mensagens/aoVivo";

const EU = "a".repeat(24), GI = "b".repeat(24), AN = "c".repeat(24);
const CANAL_GI = "f".repeat(24), CANAL_AN = "d".repeat(24);
const em = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
const msg = (id: string, autorId: string, texto: string, min: number) => ({ id, canalId: CANAL_GI, autorTipo: "humano", autorId, texto, mencoes: [], createdAt: em(min), autorNome: autorId === EU ? "Eu" : "Giulia", autorAvatar: null });

const st: any = {};
const resp = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });
const lista = () => ({
  agentes: [{ id: null, tipo: "agente", chave: "aura", titulo: "Aura", avatar: null, ultima: null, naoLidas: 0, papel: "Estudos" }],
  conversas: [
    { id: CANAL_GI, tipo: "pessoa", chave: GI, titulo: "Giulia", avatar: null, ultima: { texto: "oi", em: em(1), autorNome: "Giulia" }, naoLidas: st.naoGi ?? 0, fixada: st.fixadaGi ?? false, vistoEm: em(0) },
    { id: CANAL_AN, tipo: "pessoa", chave: AN, titulo: "Andressa", avatar: null, ultima: { texto: "tchau", em: em(5), autorNome: "Você" }, naoLidas: 0, fixada: true, vistoEm: em(90) },
  ],
});

beforeEach(() => {
  sessionStorage.clear(); localStorage.clear();
  for (const k of Object.keys(ouvintes)) delete ouvintes[k];
  Object.assign(st, { msgs: {}, lidas: 0, fixar: null as null | { status: number; body: unknown }, naoGi: 0, fixadaGi: false });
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


describe("#978 PR 2 · 11. o alfinete não anda de lugar (como no Telegram)", () => {
  it("fixada com mensagem nova: o número fica no lugar do 📌; fixada sem mensagem nova: o 📌 aparece", async () => {
    st.naoGi = 2; st.fixadaGi = true;
    render(<Mensagens />);
    const gi = await achaLinha("Giulia");
    expect(gi.querySelector("[data-fixada]")).toBeNull();
    expect(within(gi).getByLabelText("2 não lidas")).toBeTruthy();
    const an = await achaLinha("Andressa");
    expect(an.querySelector("[data-fixada]")).not.toBeNull();
  });
  it("a prévia ocupa o espaço que sobra: os ícones ficam colados à direita (nada fica no meio da linha)", async () => {
    st.naoGi = 1; st.fixadaGi = true;
    render(<Mensagens />);
    const gi = await achaLinha("Giulia");
    expect(gi.querySelector("[data-previa]")!.className).toMatch(/\bflex-1\b/);
    expect(gi.querySelector("[data-previa]")!.className).toMatch(/\bmin-w-0\b/);
  });
});

describe("#978 PR 2 · 12. o '1' da barra lateral cai na hora", () => {
  it("ao abrir uma conversa com 2 não lidas, avisa a barra '2 lidas' antes de gravar no servidor; depois do POST, pede a conferência", async () => {
    st.naoGi = 2;
    st.msgs[CANAL_GI] = [msg("m1", GI, "oi", 2), msg("m2", GI, "tá aí?", 1)];
    const avisos: (number | undefined)[] = [];
    const ouvir = (e: Event) => avisos.push((e as CustomEvent<{ lidas?: number } | null>).detail?.lidas);
    window.addEventListener(EV_MENSAGENS_LIDAS, ouvir);
    try {
      render(<Mensagens />);
      fireEvent.click(await achaLinha("Giulia"));
      await screen.findByText("tá aí?");
      await waitFor(() => expect(avisos).toContain(2));
      expect(st.lidas).toBe(0);   // o servidor ainda não foi avisado: a tela não esperou
      expect(within(await achaLinha("Giulia")).queryByLabelText(/não lidas/)).toBeNull();
      await waitFor(() => expect(st.lidas).toBe(1), { timeout: 3000 });
      await waitFor(() => expect(avisos).toContain(undefined));
      expect(avisos.filter((n) => n === 2)).toHaveLength(1);   // não desconta duas vezes
    } finally { window.removeEventListener(EV_MENSAGENS_LIDAS, ouvir); }
  });
  it("conversa silenciada não mexe no selo (ela já não contava)", async () => {
    st.naoGi = 2;
    const l = lista(); (l.conversas[0] as any).silenciada = true;
    vi.mocked(fetch).mockImplementation((async (url: string, init?: RequestInit) => {
      const u = String(url);
      if (u.startsWith("/api/mensagens")) return resp(200, l);
      if (u.includes("/lida")) return resp(200, init?.method === "POST" ? { ok: true } : { leituras: [] });
      return resp(200, { eu: { id: EU, nome: "Eu", avatar: null }, mensagens: [msg("m1", GI, "oi", 1)] });
    }) as any);
    const avisos: (number | undefined)[] = [];
    const ouvir = (e: Event) => avisos.push((e as CustomEvent<{ lidas?: number } | null>).detail?.lidas);
    window.addEventListener(EV_MENSAGENS_LIDAS, ouvir);
    try {
      render(<Mensagens />);
      fireEvent.click(await achaLinha("Giulia"));
      await screen.findAllByText("oi");
      await new Promise((r) => setTimeout(r, 50));
      expect(avisos.filter((n) => typeof n === "number")).toEqual([]);
    } finally { window.removeEventListener(EV_MENSAGENS_LIDAS, ouvir); }
  });
  it("o selo desconta na hora sem perguntar ao servidor; o aviso sem número pergunta de novo", async () => {
    let perguntas = 0;
    vi.mocked(fetch).mockImplementation((async () => { perguntas++; return resp(200, { naoLidas: 3 }); }) as any);
    const { result } = renderHook(() => useMensagensResumo());
    await waitFor(() => expect(result.current.naoLidas).toBe(3));
    const antes = perguntas;
    act(() => avisarQueLeu(2));
    expect(result.current.naoLidas).toBe(1);
    expect(perguntas).toBe(antes);
    act(() => avisarQueLeu(5));
    expect(result.current.naoLidas).toBe(0);   // nunca negativo
    act(() => avisarQueLeu());
    await waitFor(() => expect(result.current.naoLidas).toBe(3));
    expect(perguntas).toBe(antes + 1);
  });
});

describe("#978 PR 2 · 13. mensagem nova em conversa fechada aparece na hora", () => {
  it("o selo entra no canal da própria pessoa e, ao ouvir 'chegou', pergunta de novo e avisa a lista", async () => {
    vi.stubEnv("NEXT_PUBLIC_PUSHER_KEY", "k"); vi.stubEnv("NEXT_PUBLIC_PUSHER_CLUSTER", "sa1");
    assinados.length = 0;
    let n = 1, perguntas = 0;
    vi.mocked(fetch).mockImplementation((async () => { perguntas++; return resp(200, { naoLidas: n, eu: EU }); }) as any);
    const naJanela = vi.fn();
    window.addEventListener(EV_CHEGOU_JANELA, naJanela);
    try {
      const { result } = renderHook(() => useMensagensResumo());
      await waitFor(() => expect(assinados).toContain(`private-mensagens-${EU}`));
      await waitFor(() => expect(result.current.naoLidas).toBe(1));
      const antes = perguntas;
      n = 2;
      act(() => ouvintes[EV_CHEGOU]({ canalId: CANAL_GI }));
      await waitFor(() => expect(result.current.naoLidas).toBe(2));
      expect(perguntas).toBe(antes + 1);
      expect(naJanela).toHaveBeenCalledTimes(1);
    } finally { window.removeEventListener(EV_CHEGOU_JANELA, naJanela); }
  });
  it("sem as chaves do Pusher, não entra em canal nenhum (fica o intervalo de sempre)", async () => {
    assinados.length = 0;
    vi.mocked(fetch).mockImplementation((async () => resp(200, { naoLidas: 0, eu: EU })) as any);
    const { result } = renderHook(() => useMensagensResumo());
    await waitFor(() => expect(result.current.pronto).toBe(true));
    expect(assinados).toEqual([]);
  });
  it("a lista recarrega logo depois do 'chegou' (sem esperar os 20 s)", async () => {
    render(<Mensagens />);
    await achaLinha("Giulia");
    const daLista = () => vi.mocked(fetch).mock.calls.filter((c) => String(c[0]) === "/api/mensagens").length;
    const antes = daLista();
    act(() => { window.dispatchEvent(new Event(EV_CHEGOU_JANELA)); window.dispatchEvent(new Event(EV_CHEGOU_JANELA)); });
    await waitFor(() => expect(daLista()).toBe(antes + 1));
    await new Promise((r) => setTimeout(r, 400));
    expect(daLista()).toBe(antes + 1);   // dois avisos seguidos = uma consulta
  });
});
