// @vitest-environment jsdom
/**
 * #998 PR 1 — na tela: as mensagens antigas ao rolar para cima, a busca e o "ir até" na conversa toda (2), encaminhar com
 * o PDF (3), o que não se edita (4), o 🔖 que some na hora (5) e discreto (6), e o fim da conversa à vista (7).
 * Rolagem e tamanho aqui são simulados (jsdom não tem layout): provam a lógica — o teste de verdade fica no doc.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, within, act } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";

vi.mock("@/lib/ui/useIsMobile", () => ({ useIsMobile: () => false, QUERY_MOBILE: "M", QUERY_CELULAR: "C", QUERY_CELULAR_DEITADO: "D" }));
vi.mock("@/components/study/ChatMarkdown", () => ({ default: ({ text }: any) => <div>{text}</div> }));
vi.mock("@/components/agents/AgentAvatar", () => ({ default: ({ nome }: any) => <span>{nome?.[0]}</span> }));
vi.mock("pusher-js", () => ({ default: class { subscribe() { return { bind() {} }; } unsubscribe() {} disconnect() {} } }));
import Mensagens from "./Mensagens";

const EU = "a".repeat(24), GI = "b".repeat(24), CANAL = "f".repeat(24), ANA = "d".repeat(24), ANX = "5".repeat(24);
const idDe = (n: number) => n.toString(16).padStart(24, "0");
const base = Date.now() - 20 * 60_000;
const msg = (n: number, texto = `m${n}`, extra: any = {}) => ({ id: idDe(n), canalId: CANAL, autorTipo: "humano", autorId: GI, texto, mencoes: [], createdAt: new Date(base + n * 1000).toISOString(), autorNome: "Giulia", autorAvatar: null, ...extra });
const st: any = {};
const resp = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });

class RO { static todos: RO[] = []; alvos: Element[] = []; constructor(public cb: () => void) { RO.todos.push(this); } observe(e: Element) { this.alvos.push(e); } unobserve() {} disconnect() { this.alvos = []; } }

beforeEach(() => {
  sessionStorage.clear(); localStorage.clear();
  RO.todos = [];
  vi.stubGlobal("ResizeObserver", RO);
  // a conversa tem 9 mensagens; a tela abre com as 3 últimas e as páginas trazem 3
  Object.assign(st, { todas: Array.from({ length: 9 }, (_, i) => msg(i + 1)), gets: [], posts: [], falha: false, salvas: [] });
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const u = new URL(String(url), "http://x"), p = u.pathname, metodo = init?.method ?? "GET";
    if (metodo !== "GET") st.posts.push([p, init?.body ? JSON.parse(String(init.body)) : null]); else st.gets.push(p + u.search);
    if (p === "/api/mensagens/salvas") return resp(200, { salvas: st.salvas, eu: EU });
    if (p === "/api/mensagens") return resp(200, { agentes: [], arquivadas: [], conversas: [
      { id: CANAL, tipo: "pessoa", chave: GI, titulo: "Giulia", avatar: null, ultima: { texto: "x", em: new Date().toISOString(), autorNome: "Giulia" }, naoLidas: 0 },
      { id: ANA, tipo: "pessoa", chave: "9".repeat(24), titulo: "Ana", avatar: null, ultima: { texto: "y", em: new Date().toISOString(), autorNome: "Ana" }, naoLidas: 0 },
    ] });
    if (p.endsWith("/lida")) return resp(200, { leituras: [] });
    if (p.endsWith("/salvar")) return resp(st.falha ? 500 : 200, { ok: true });
    if (p.endsWith("/antigas")) {
      if (st.falha) return resp(500, {});
      const i = st.todas.findIndex((m: any) => m.id === u.searchParams.get("antes")!.split("_")[1]);
      const ate = u.searchParams.get("ate");
      const alvo = ate ? st.todas.findIndex((m: any) => m.id === ate) : -1;
      if (ate && alvo < 0) return resp(404, {});
      const de = ate ? alvo : Math.max(0, i - 3);
      return resp(200, { mensagens: st.todas.slice(de, i), antigas: de > 0 ? `x_${st.todas[de].id}` : null });
    }
    if (p.endsWith("/buscar")) return resp(st.falha ? 500 : 200, { ids: st.todas.filter((m: any) => m.texto.includes(u.searchParams.get("q")!)).map((m: any) => m.id) });
    if (p.endsWith("/mensagem")) return resp(201, { mensagem: msg(99, "ok", { autorId: EU }) });
    if (p === `/api/canal/${CANAL}`) {
      const ult = u.searchParams.has("desde") ? [] : st.todas.slice(-3);
      return resp(200, { eu: { id: EU, nome: "Eu", avatar: null }, mensagens: ult, antigas: st.todas.length > 3 ? `x_${ult[0]?.id}` : null });
    }
    return resp(200, {});
  }));
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const naTela = () => [...document.querySelectorAll<HTMLElement>("[data-msg-id]")].map((e) => parseInt(e.dataset.msgId!, 16));
const rolagem = () => document.querySelector<HTMLElement>("[data-conversa-rolagem]")!;
const abrir = async () => {
  render(<Mensagens />);
  await screen.findAllByText("Giulia");
  fireEvent.click(screen.getAllByText("Giulia").map((e) => e.closest("button")).find((b) => b?.closest("[data-lista-conversas]"))!);
  await waitFor(() => expect(naTela().length).toBeGreaterThan(0));
};
const medir = (o: { scrollTop?: number; scrollHeight: number; clientHeight: number }) => {
  const el = rolagem();
  Object.defineProperty(el, "scrollHeight", { configurable: true, value: o.scrollHeight });
  Object.defineProperty(el, "clientHeight", { configurable: true, value: o.clientHeight });
  if (o.scrollTop !== undefined) el.scrollTop = o.scrollTop;
};
const paraCima = () => { medir({ scrollTop: 0, scrollHeight: 2000, clientHeight: 500 }); fireEvent.scroll(rolagem()); };
const bolha = (n: number) => document.querySelector<HTMLElement>(`[data-msg-id="${idDe(n)}"]`)!;
const menu = (n: number) => { fireEvent.click(within(bolha(n)).getByRole("button", { name: "Ações da mensagem" })); return screen.getByRole("menu", { name: "Ações da mensagem" }); };
const pedidos = (fim: string) => st.gets.filter((g: string) => g.includes(fim));

describe("#998 · item 2: as mensagens antigas", () => {
  it("rolar para cima traz as de antes, página a página, até a primeira — e aí para de pedir", async () => {
    await abrir();
    expect(naTela()).toEqual([7, 8, 9]);
    paraCima();
    await waitFor(() => expect(naTela()).toEqual([4, 5, 6, 7, 8, 9]));
    paraCima();
    await waitFor(() => expect(naTela()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]));
    paraCima();
    await act(async () => { await Promise.resolve(); });
    expect(pedidos("/antigas")).toHaveLength(2);
    // as antigas não contam como mensagens novas que chegaram
    expect(screen.getByRole("button", { name: "Ir para o fim" })).toBeTruthy();
  });
  it("a mensagem que estava no alto continua no mesmo lugar da tela", async () => {
    await abrir();
    // cada mensagem ocupa 100px: a posição é a ordem dela menos o quanto rolou
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const i = this.dataset?.msgId ? naTela().indexOf(parseInt(this.dataset.msgId, 16)) : -1;
      const top = i < 0 ? 0 : i * 100 - rolagem().scrollTop;
      return { top, bottom: i < 0 ? 500 : top + 100, left: 0, right: 0, width: 0, height: 100, x: 0, y: top, toJSON: () => ({}) } as DOMRect;
    });
    medir({ scrollTop: 130, scrollHeight: 2000, clientHeight: 500 });
    fireEvent.scroll(rolagem());
    await waitFor(() => expect(naTela()).toHaveLength(6));
    expect(rolagem().scrollTop).toBe(430); // entraram 3 × 100px em cima
  });
  it("falhou: diz e deixa tentar de novo", async () => {
    await abrir();
    st.falha = true; paraCima();
    const b = await screen.findByRole("button", { name: /Tentar de novo/ });
    st.falha = false; fireEvent.click(b);
    await waitFor(() => expect(naTela()).toHaveLength(6));
    expect(screen.queryByRole("button", { name: /Tentar de novo/ })).toBeNull();
  });
  it("a busca acha na conversa toda; ir ao achado antigo traz até ele", async () => {
    st.todas[1].texto = "prova antiga"; st.todas[8].texto = "prova nova";
    await abrir();
    fireEvent.click(screen.getByRole("button", { name: /Buscar na conversa/ }));
    fireEvent.change(screen.getByRole("textbox", { name: "Buscar nesta conversa" }), { target: { value: "prova" } });
    expect(await screen.findByText("2 de 2")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Achado anterior" }));
    expect(await screen.findByText("1 de 2")).toBeTruthy();
    await waitFor(() => expect(naTela()).toEqual([2, 3, 4, 5, 6, 7, 8, 9]));
    await waitFor(() => expect(vi.mocked(Element.prototype.scrollIntoView).mock.instances.at(-1)).toBe(bolha(2)));
    expect(screen.getByText("1 de 2")).toBeTruthy();
  });
  it("tocar na resposta citada vai até a original, mesmo fora da tela; se ela não existe mais, avisa", async () => {
    st.todas[8].respondeA = { id: idDe(3), autorId: GI, autorNome: "Giulia", texto: "m3" };
    st.todas[7].respondeA = { id: idDe(500), autorId: GI, autorNome: "Giulia", texto: "sumida" };
    await abrir();
    fireEvent.click(within(bolha(9)).getByRole("button", { name: /Ir para a mensagem/ }));
    await waitFor(() => expect(naTela()).toEqual([3, 4, 5, 6, 7, 8, 9]));
    fireEvent.click(within(bolha(8)).getByRole("button", { name: /Ir para a mensagem/ }));
    expect(await screen.findByText("Essa mensagem não está mais nesta conversa.")).toBeTruthy();
  });
});

describe("#998 · itens 3 e 4: encaminhar e editar", () => {
  const anexos = [{ id: ANX, nome: "Resumo.pdf", bytes: 10, paginas: 1 }];
  const enquete = { pergunta: "Que dia?", opcoes: [{ texto: "sáb", quem: [] }, { texto: "dom", quem: [] }] };
  it("encaminhar um PDF pede o arquivo, não manda só o nome", async () => {
    st.todas[8] = msg(9, "📎 Resumo.pdf", { anexos });
    await abrir();
    fireEvent.click(within(menu(9)).getByRole("menuitem", { name: /Encaminhar/ }));
    fireEvent.click(await screen.findByRole("checkbox", { name: /Ana/ }));
    fireEvent.click(screen.getByRole("button", { name: "Enviar (1)" }));
    await waitFor(() => expect(st.posts.filter((p: any) => p[0].endsWith("/mensagem"))).toEqual([[`/api/canal/${ANA}/mensagem`, { texto: "", encaminhar: { canalId: CANAL, mensagemId: idDe(9) } }]]));
  });
  it("a enquete não tem Encaminhar nem Editar; o PDF só tem Editar com legenda", async () => {
    const agora = { autorId: EU, createdAt: new Date().toISOString() };
    st.todas[6] = msg(7, "📊 Que dia?", { ...agora, enquete });
    st.todas[7] = msg(8, "📎 Resumo.pdf", { ...agora, anexos });
    st.todas[8] = msg(9, "olha isso", { ...agora, anexos });
    await abrir();
    const itens = (n: number) => { const t = within(menu(n)).getAllByRole("menuitem").map((e) => e.textContent!.trim()); fireEvent.keyDown(window, { key: "Escape" }); return t; };
    const e = itens(7);
    expect(e).not.toContain("Encaminhar"); expect(e).not.toContain("Editar");
    expect(itens(8)).toContain("Encaminhar"); expect(itens(8)).not.toContain("Editar");
    expect(itens(9)).toContain("Editar");
  });
});

describe("#998 · itens 5 e 6: o marcador", () => {
  const abrirSalvas = async () => {
    st.todas[8].salva = true; st.salvas = [{ ...st.todas[8] }];
    await abrir();
    expect(within(bolha(9)).getByRole("img", { name: "salva" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Mensagens salvas" }));
    return screen.findByRole("button", { name: "Tirar dos salvos" });
  };
  it("tirar pela lista some da bolha na hora; se o servidor recusar, volta", async () => {
    let b = await abrirSalvas();
    fireEvent.click(b);
    expect(within(bolha(9)).queryByRole("img", { name: "salva" })).toBeNull();
    cleanup(); st.falha = true;
    b = await abrirSalvas();
    fireEvent.click(b);
    expect(within(bolha(9)).queryByRole("img", { name: "salva" })).toBeNull();
    await waitFor(() => expect(within(bolha(9)).getByRole("img", { name: "salva" })).toBeTruthy());
  });
  it("tirar pela conversa some também da lista das Salvas", async () => {
    await abrirSalvas();
    fireEvent.click(within(menu(9)).getByRole("menuitem", { name: /Tirar dos salvos/ }));
    expect(await screen.findByText("Nada salvo ainda")).toBeTruthy();
  });
  it("discreto: na bolha só o contorno; na lista, sem borda e sem fundo", async () => {
    await abrirSalvas();
    expect(within(bolha(9)).getByRole("img", { name: "salva" }).getAttribute("class")).not.toContain("fill-current");
    expect(document.querySelector("[data-ver-salvas]")!.className).not.toMatch(/(^|\s)(border|bg-)/);
  });
});

describe("#998 · item 7: o fim da conversa à vista", () => {
  const mudouDeTamanho = () => act(() => { for (const r of RO.todos) if (r.alvos.includes(rolagem())) r.cb(); });
  it("no fim, a conversa acompanha; lendo mais acima, nada se mexe", async () => {
    await abrir();
    medir({ scrollTop: 1500, scrollHeight: 2000, clientHeight: 500 });
    fireEvent.scroll(rolagem());
    medir({ scrollHeight: 2000, clientHeight: 435 }); // a bandeja do PDF apareceu
    mudouDeTamanho();
    expect(rolagem().scrollTop).toBe(2000);
    medir({ scrollTop: 700, scrollHeight: 2000, clientHeight: 435 });
    fireEvent.scroll(rolagem());
    mudouDeTamanho();
    expect(rolagem().scrollTop).toBe(700);
  });
});

describe("#998 · item 8: a barra do Menu", () => {
  it("scrollbar-width só no Firefox (no Chrome ela traz de volta a barra do sistema, com setas)", () => {
    const page = readFileSync(join(process.cwd(), "app/research-lab/page.tsx"), "utf8");
    const css = page.slice(page.indexOf("const BARRAS_DE_ROLAGEM"), page.indexOf(".no-scrollbar {"));
    expect(css).toMatch(/@supports not selector\(::-webkit-scrollbar\) \{ \.custom-scrollbar \{ scrollbar-width: thin/);
    expect(css.match(/scrollbar-width/g)).toHaveLength(1);
  });
});
