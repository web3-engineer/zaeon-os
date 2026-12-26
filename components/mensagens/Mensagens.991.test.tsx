// @vitest-environment jsdom
/**
 * #991 PR 1 — Mensagens: celular deitado, Foco em tela cheia, campo vazio, encaminhar/enviar para até 5, selecionar
 * várias, arrastar e colar PDF e atalhos de teclado.
 * Os toques e o arrastar aqui são simulados (jsdom): provam a lógica, não o aparelho — o teste de verdade fica no doc.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const tela = vi.hoisted(() => ({ celular: false, consultas: [] as (string | undefined)[] }));
vi.mock("@/lib/ui/useIsMobile", () => ({
  useIsMobile: (q?: string) => { tela.consultas.push(q); return tela.celular; },
  QUERY_MOBILE: "Q_MOBILE", QUERY_CELULAR: "Q_CELULAR", QUERY_CELULAR_DEITADO: "Q_DEITADO",
}));
vi.mock("@/components/study/ChatMarkdown", () => ({ default: ({ text }: any) => <div>{text}</div> }));
vi.mock("@/components/agents/AgentAvatar", () => ({ default: ({ nome }: any) => <span data-agent-avatar="" aria-hidden>{nome?.[0]}</span> }));
vi.mock("pusher-js", () => ({ default: class { subscribe() { return { bind() {} }; } unsubscribe() {} disconnect() {} } }));

import Mensagens from "./Mensagens";
import { MAX_DESTINOS, textoFalhou, textoFeito } from "./Encaminhar";
import { temArquivos, textoDeVarias } from "./Conversa";
import { listaDeAtalhos, proximaConversa, teclaCtrl } from "./Atalhos";
import { emTelaCheia, pedirTelaCheia, sairTelaCheia, SAIDA_FOCO_MS } from "@/lib/ui/telaCheia";

const EU = "a".repeat(24), GI = "b".repeat(24);
const id = (n: number) => String(n).repeat(24).slice(0, 24);
const CANAL_GI = "f".repeat(24);
// as outras conversas: Ana, Bia, Caio, Duda, Enzo, Flor (6 — uma a mais que o limite de 5)
const NOMES = ["Ana", "Bia", "Caio", "Duda", "Enzo", "Flor"];
const canal = (i: number) => `${"e".repeat(23)}${i}`;
const M1 = id(1), M2 = id(2), M3 = id(3);
const em = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
const msg = (mid: string, autorId: string, texto: string, min: number) => ({ id: mid, canalId: CANAL_GI, autorTipo: "humano", autorId, texto, mencoes: [], createdAt: em(min), autorNome: autorId === EU ? "Eu" : "Giulia", autorAvatar: null });

const st: any = {};
const resp = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });
const lista = () => ({
  agentes: [],
  conversas: [
    { id: CANAL_GI, tipo: "pessoa", chave: GI, titulo: "Giulia", avatar: null, ultima: { texto: "oi", em: em(1), autorNome: "Giulia" }, naoLidas: 0, vistoEm: em(0) },
    ...NOMES.map((n, i) => ({ id: canal(i), tipo: "pessoa", chave: `${"c".repeat(23)}${i}`, titulo: n, avatar: null, ultima: { texto: "tchau", em: em(30 + i), autorNome: n }, naoLidas: 0, vistoEm: em(0) })),
  ],
  arquivadas: [],
});

beforeEach(() => {
  sessionStorage.clear(); localStorage.clear();
  tela.celular = false; tela.consultas = [];
  Object.assign(st, {
    chamadas: [],
    falhar: new Set<string>(),
    msgs: [msg(M1, GI, "qual é a prova de amanhã?", 4), msg(M2, EU, "acho que bio", 3), msg(M3, EU, "vou estudar hoje", 2)],
  });
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url), metodo = init?.method ?? "GET";
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    if (metodo !== "GET") st.chamadas.push([metodo, u, body]);
    if (u.startsWith("/api/mensagens/pessoa")) return resp(200, { pessoas: [] });
    if (u.startsWith("/api/mensagens")) return resp(200, lista());
    if (u.includes("/lida")) return resp(200, metodo === "POST" ? { ok: true } : { leituras: [] });
    const mPost = u.match(/^\/api\/canal\/([a-f0-9]{24})\/mensagem$/);
    if (mPost && metodo === "POST") return st.falhar.has(mPost[1]) ? resp(500, { error: "falhou" }) : resp(200, { mensagem: msg("9".repeat(24), EU, body.texto, 0) });
    if (/\/mensagem\/[a-f0-9]{24}\?para=/.test(u) && metodo === "DELETE") return resp(200, {});
    if (/\/apagar-varias$/.test(u) && metodo === "POST") return resp(200, { ok: true, para: body.para, ids: body.ids });
    if (/^\/api\/canal\/[a-f0-9]{24}/.test(u)) return resp(200, { eu: { id: EU, nome: "Eu", avatar: null }, mensagens: u.includes("desde=") ? [] : st.msgs });
    return resp(404, {});
  }));
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const naLista = (nome: string) => screen.getAllByText(nome).map((e) => e.closest("button")).find((x) => x?.closest("[data-lista-conversas]"))!;
const abrirGiulia = async () => {
  render(<Mensagens />);
  await screen.findAllByText("Giulia");
  fireEvent.click(naLista("Giulia"));
  await screen.findByText("acho que bio");
};
const linha = (texto: string) => screen.getAllByText(texto).map((e) => e.closest("[data-msg-id]") as HTMLElement).find(Boolean)!;
const abrirMenu = (texto: string) => {
  fireEvent.click(within(linha(texto)).getByRole("button", { name: "Ações da mensagem" }));
  return screen.getByRole("menu", { name: "Ações da mensagem" });
};
const campo = () => screen.getByRole("textbox", { name: "Mensagem" }) as HTMLTextAreaElement;
const postsPara = (canalId: string) => st.chamadas.filter((c: any[]) => c[0] === "POST" && c[1] === `/api/canal/${canalId}/mensagem`).map((c: any[]) => c[2].texto);
const ler = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("#991 · achado 1: celular deitado", () => {
  it("as Mensagens perguntam pelo celular EM PÉ OU DEITADO (QUERY_CELULAR), não só pela largura", async () => {
    render(<Mensagens />);
    await screen.findAllByText("Giulia");
    expect(tela.consultas).toContain("Q_CELULAR");
    expect(tela.consultas).not.toContain(undefined);
  });
  it("no celular (deitado também): só a conversa, de ponta a ponta; o ‹ volta para a lista", async () => {
    tela.celular = true;
    await abrirGiulia();
    expect(document.querySelector("[data-lista-conversas]")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    expect(await screen.findByText("Ana")).toBeTruthy();
    expect(screen.queryByText("acho que bio")).toBeNull();
  });
});

describe("#991 · achado 2: Foco no celular em tela cheia", () => {
  it("pede tela cheia escondendo os botões do Android (navigationUI: hide)", async () => {
    const doc: any = { documentElement: { requestFullscreen: vi.fn(async () => { doc.fullscreenElement = {}; }) }, fullscreenElement: null };
    expect(await pedirTelaCheia(doc)).toBe(true);
    expect(doc.documentElement.requestFullscreen).toHaveBeenCalledWith({ navigationUI: "hide" });
    expect(emTelaCheia(doc)).toBe(true);
  });
  it("no iPhone (sem tela cheia) ou sem toque, devolve false e não quebra", async () => {
    expect(await pedirTelaCheia({ documentElement: {} } as any)).toBe(false);
    expect(await pedirTelaCheia({ documentElement: { requestFullscreen: async () => { throw new Error("sem gesto"); } } } as any)).toBe(false);
  });
  it("sair só chama o exitFullscreen se estiver em tela cheia", async () => {
    const sair = vi.fn(async () => undefined);
    await sairTelaCheia({ fullscreenElement: null, exitFullscreen: sair } as any);
    expect(sair).not.toHaveBeenCalled();
    await sairTelaCheia({ fullscreenElement: {}, exitFullscreen: sair } as any);
    expect(sair).toHaveBeenCalledTimes(1);
  });
  it("o 'Sair do foco' fica no alto, some em 3 s e volta tocando no topo; sair da tela cheia sai do Foco", () => {
    const lab = ler("app/research-lab/page.tsx");
    expect(SAIDA_FOCO_MS).toBe(3000);
    expect(lab).toContain("pedirTelaCheia()");
    expect(lab).toContain('data-saida-foco={saidaVisivel ? "sim" : "nao"}');
    // #991 PR 2 (achado 17): mais colada no alto (8px → 4px); a tela desce enquanto ela aparece
    expect(lab).toContain('style={{ top: "calc(4px + env(safe-area-inset-top))" }}');
    expect(lab).not.toContain('style={{ bottom: "calc(12px + env(safe-area-inset-bottom))" }}');
    expect(lab).toContain("e.clientY <= TOPO_SAIDA_FOCO_PX");
    expect(lab).toContain("capture: true, passive: true");
    expect(lab).toContain('document.addEventListener("fullscreenchange", mudou)');
    for (const l of ["pt", "en", "es", "fr", "de", "ko", "zh"]) expect(JSON.parse(ler(`public/locales/${l}/common.json`)).labSidebar.exitFocusHint).toBeTruthy();
  });
});

describe("#991 · achado 3: o campo vazio volta a 1 linha", () => {
  it("vazio, o campo não é medido (antes ficava com a altura do placeholder quebrado: 160 px)", async () => {
    await abrirGiulia();
    Object.defineProperty(campo(), "scrollHeight", { get: () => 160, configurable: true });
    fireEvent.change(campo(), { target: { value: "oi" } });
    await waitFor(() => expect(campo().style.height).toBe("160px"));
    fireEvent.change(campo(), { target: { value: "" } });
    await waitFor(() => expect(campo().style.height).toBe(""));
    campo().style.height = "160px";
    fireEvent(window, new Event("resize"));
    expect(campo().style.height).toBe("");
  });
  it("mede de novo quando a LARGURA do campo muda (ResizeObserver), não só no resize da janela", async () => {
    const obs: { cb: () => void; alvos: Element[] }[] = [];
    vi.stubGlobal("ResizeObserver", class { cb: () => void; alvos: Element[] = []; constructor(cb: () => void) { this.cb = cb; obs.push(this as any); } observe(el: Element) { this.alvos.push(el); } disconnect() {} });
    await abrirGiulia();
    const o = obs.find((x) => x.alvos.includes(campo()))!;
    expect(o).toBeTruthy();
    fireEvent.change(campo(), { target: { value: "oi" } });
    campo().style.height = "999px";
    Object.defineProperty(campo(), "clientWidth", { value: 500, configurable: true });
    o.cb();
    expect(campo().style.height).not.toBe("999px");
  });
});

describe("#991 · item 4: encaminhar para até 5", () => {
  it("marca com ✓ (não envia ao tocar), mostra os chips e a contagem; 'Enviar (2)' manda para as duas, com a nota no fim", async () => {
    await abrirGiulia();
    fireEvent.click(within(abrirMenu("acho que bio")).getByRole("menuitem", { name: /Encaminhar/ }));
    const j = await screen.findByRole("dialog", { name: "Encaminhar para…" });
    fireEvent.click(await within(j).findByRole("checkbox", { name: /Ana/ }));
    expect(postsPara(canal(0))).toEqual([]);
    fireEvent.click(within(j).getByRole("checkbox", { name: /Bia/ }));
    expect(within(j).getByText("2 de 5 escolhidas")).toBeTruthy();
    expect(within(within(j).getByRole("list", { name: "Escolhidas" })).getByRole("button", { name: "Tirar Ana" })).toBeTruthy();
    fireEvent.change(within(j).getByRole("textbox", { name: "Nota (opcional)" }), { target: { value: "olha isso" } });
    fireEvent.click(within(j).getByRole("button", { name: "Enviar (2)" }));
    await waitFor(() => expect(postsPara(canal(1))).toEqual(["acho que bio", "olha isso"]));
    expect(postsPara(canal(0))).toEqual(["acho que bio", "olha isso"]);
    expect(await screen.findByText("Encaminhada para 2 conversas")).toBeTruthy();
    expect(screen.queryByRole("dialog", { name: "Encaminhar para…" })).toBeNull();
  });
  it("no limite de 5 as outras apagam e tocar numa delas avisa; o ✕ do chip tira", async () => {
    await abrirGiulia();
    fireEvent.click(within(abrirMenu("acho que bio")).getByRole("menuitem", { name: /Encaminhar/ }));
    const j = await screen.findByRole("dialog", { name: "Encaminhar para…" });
    await within(j).findByRole("checkbox", { name: /Ana/ });
    for (const n of NOMES.slice(0, MAX_DESTINOS)) fireEvent.click(within(j).getByRole("checkbox", { name: new RegExp(n) }));
    expect(within(j).getByText("5 de 5 escolhidas")).toBeTruthy();
    const flor = within(j).getByRole("checkbox", { name: /Flor/ });
    expect(flor.dataset.apagado).toBe("sim");
    fireEvent.click(flor);
    expect(flor.getAttribute("aria-checked")).toBe("false");
    expect(within(j).getByText("Dá para mandar para até 5 conversas de uma vez.")).toBeTruthy();
    fireEvent.click(within(j).getByRole("button", { name: "Tirar Ana" }));
    expect(within(j).getByText("4 de 5 escolhidas")).toBeTruthy();
    expect(flor.dataset.apagado).toBeUndefined();
  });
  it("se uma falha, diz qual e deixa só ela marcada para tentar de novo (as outras não recebem duas vezes)", async () => {
    st.falhar.add(canal(1));
    await abrirGiulia();
    fireEvent.click(within(abrirMenu("acho que bio")).getByRole("menuitem", { name: /Encaminhar/ }));
    const j = await screen.findByRole("dialog", { name: "Encaminhar para…" });
    fireEvent.click(await within(j).findByRole("checkbox", { name: /Ana/ }));
    fireEvent.click(within(j).getByRole("checkbox", { name: /Bia/ }));
    fireEvent.click(within(j).getByRole("button", { name: "Enviar (2)" }));
    expect(await within(j).findByRole("alert")).toHaveProperty("textContent", "Não foi para Bia. Tente de novo.");
    expect(await screen.findByText("Encaminhada para Ana")).toBeTruthy();
    expect(within(j).getByRole("checkbox", { name: /Ana/ }).getAttribute("aria-checked")).toBe("false");
    st.falhar.clear();
    fireEvent.click(within(j).getByRole("button", { name: "Enviar (1)" }));
    await waitFor(() => expect(postsPara(canal(1)).length).toBe(2));
    expect(postsPara(canal(0))).toEqual(["acho que bio"]);
  });
  it("os textos", () => {
    expect(textoFeito("Encaminhada", [{ titulo: "Ana" }])).toBe("Encaminhada para Ana");
    expect(textoFeito("Enviada", [{ titulo: "Ana" }, { titulo: "Bia" }, { titulo: "Caio" }])).toBe("Enviada para 3 conversas");
    expect(textoFalhou([{ titulo: "Ana" }, { titulo: "Bia" }, { titulo: "Caio" }])).toBe("Não foi para Ana, Bia e Caio. Tente de novo.");
  });
});

describe("#991 · item 5: enviar para várias", () => {
  it("Nova conversa → Enviar para várias: escreve uma vez e vai separado para cada conversa escolhida", async () => {
    render(<Mensagens />);
    await screen.findAllByText("Giulia");
    fireEvent.click(screen.getAllByRole("button", { name: "Nova conversa" })[0]);
    fireEvent.click(await screen.findByRole("button", { name: /Enviar para várias/ }));
    const j = await screen.findByRole("dialog", { name: "Enviar para várias" });
    const enviar = within(j).getByRole("button", { name: "Enviar" }) as HTMLButtonElement;
    expect(enviar.disabled).toBe(true);
    fireEvent.change(within(j).getByRole("textbox", { name: "Mensagem para as conversas escolhidas" }), { target: { value: "prova amanhã às 8h" } });
    fireEvent.click(await within(j).findByRole("checkbox", { name: /Ana/ }));
    fireEvent.click(within(j).getByRole("checkbox", { name: /Caio/ }));
    expect(within(j).queryByRole("textbox", { name: "Nota (opcional)" })).toBeNull();
    fireEvent.click(within(j).getByRole("button", { name: "Enviar (2)" }));
    await waitFor(() => expect(postsPara(canal(2))).toEqual(["prova amanhã às 8h"]));
    expect(postsPara(canal(0))).toEqual(["prova amanhã às 8h"]);
    expect(await screen.findByText("Enviada para 2 conversas")).toBeTruthy();
  });
});

describe("#991 · item 6: selecionar várias mensagens", () => {
  it("Selecionar → marca outras → a barra troca o campo; Copiar junta os textos (com o nome quando são duas pessoas)", async () => {
    const escrever = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText: escrever }, configurable: true });
    await abrirGiulia();
    fireEvent.click(within(abrirMenu("qual é a prova de amanhã?")).getByRole("menuitem", { name: /Selecionar/ }));
    const barra = screen.getByRole("toolbar", { name: "Mensagens selecionadas" });
    expect(screen.queryByRole("textbox", { name: "Mensagem" })).toBeNull();
    expect(within(barra).getByText("1 selecionada")).toBeTruthy();
    fireEvent.click(screen.getByRole("checkbox", { name: /acho que bio/ }));
    expect(within(barra).getByText("2 selecionadas")).toBeTruthy();
    // uma de outra pessoa na seleção: nada de Apagar
    expect(within(barra).queryByRole("button", { name: "Apagar as selecionadas" })).toBeNull();
    fireEvent.click(within(barra).getByRole("button", { name: "Copiar as selecionadas" }));
    await waitFor(() => expect(escrever).toHaveBeenCalledWith("Giulia: qual é a prova de amanhã?\nEu: acho que bio"));
    expect(await screen.findByRole("textbox", { name: "Mensagem" })).toBeTruthy();
  });
  it("só as minhas: Apagar pergunta e apaga as duas; Esc sai da seleção", async () => {
    await abrirGiulia();
    fireEvent.click(within(abrirMenu("acho que bio")).getByRole("menuitem", { name: /Selecionar/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /vou estudar hoje/ }));
    const barra = screen.getByRole("toolbar", { name: "Mensagens selecionadas" });
    fireEvent.click(within(barra).getByRole("button", { name: "Apagar as selecionadas" }));
    expect(within(barra).getByText("Apagar 2 mensagens?")).toBeTruthy();
    fireEvent.click(within(barra).getByRole("button", { name: "Para mim" }));
    // #991 PR 2 (achado 16): as duas num pedido só (antes: um DELETE por mensagem, um esperando o outro)
    await waitFor(() => expect(st.chamadas.filter((c: any[]) => c[1] === `/api/canal/${CANAL_GI}/apagar-varias`)).toEqual([
      ["POST", `/api/canal/${CANAL_GI}/apagar-varias`, { ids: [M2, M3], para: "mim" }],
    ]));
    expect(st.chamadas.filter((c: any[]) => c[0] === "DELETE")).toEqual([]);
    await waitFor(() => expect(screen.queryByText("acho que bio")).toBeNull());
    expect(await screen.findByText("2 mensagens apagadas")).toBeTruthy();
    fireEvent.click(within(abrirMenu("qual é a prova de amanhã?")).getByRole("menuitem", { name: /Selecionar/ }));
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("toolbar", { name: "Mensagens selecionadas" })).toBeNull());
  });
  it("Encaminhar as selecionadas manda as duas, na ordem da conversa, e sai da seleção", async () => {
    await abrirGiulia();
    fireEvent.click(within(abrirMenu("vou estudar hoje")).getByRole("menuitem", { name: /Selecionar/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /qual é a prova/ }));
    fireEvent.click(screen.getByRole("button", { name: "Encaminhar as selecionadas" }));
    const j = await screen.findByRole("dialog", { name: "Encaminhar para…" });
    expect(within(j).getByText("2 mensagens")).toBeTruthy();
    fireEvent.click(await within(j).findByRole("checkbox", { name: /Duda/ }));
    fireEvent.click(within(j).getByRole("button", { name: "Enviar (1)" }));
    await waitFor(() => expect(postsPara(canal(3))).toEqual(["qual é a prova de amanhã?", "vou estudar hoje"]));
    expect(await screen.findByText("Encaminhadas para Duda")).toBeTruthy();
    expect(screen.queryByRole("toolbar", { name: "Mensagens selecionadas" })).toBeNull();
  });
  it("textoDeVarias: uma pessoa só → só os textos", () => {
    expect(textoDeVarias([{ autorId: "x", texto: "a" }, { autorId: "x", texto: "b" }], () => "X")).toBe("a\nb");
  });
});

describe("#991 · item 10: arrastar e colar arquivo", () => {
  const dt = (files: File[]) => ({ types: ["Files"], files, dropEffect: "none" });
  it("arrastando um arquivo aparece 'Solte aqui para enviar'; soltar anexa (o que não é PDF nem foto é avisado)", async () => {
    await abrirGiulia();
    const area = screen.getByRole("region", { name: "Conversa" }).firstElementChild as HTMLElement;
    const zip = new File(["x"], "coisas.zip", { type: "application/zip" });
    fireEvent.dragEnter(area, { dataTransfer: dt([zip]) });
    expect(screen.getByText("Solte aqui para enviar")).toBeTruthy();
    fireEvent.drop(area, { dataTransfer: dt([zip]) });
    expect(screen.queryByText("Solte aqui para enviar")).toBeNull();
    expect(await screen.findByText(/coisas\.zip ficou de fora/)).toBeTruthy();
  });
  it("arrastar texto (não arquivo) não mostra a faixa", async () => {
    await abrirGiulia();
    const area = screen.getByRole("region", { name: "Conversa" }).firstElementChild as HTMLElement;
    fireEvent.dragEnter(area, { dataTransfer: { types: ["text/plain"], files: [] } });
    expect(screen.queryByText("Solte aqui para enviar")).toBeNull();
    expect(temArquivos(["text/plain"])).toBe(false);
    expect(temArquivos(["Files", "text/plain"])).toBe(true);
  });
  it("Ctrl+V com um arquivo no campo anexa (sem colar texto)", async () => {
    await abrirGiulia();
    fireEvent.paste(campo(), { clipboardData: { files: [new File(["x"], "nota.txt", { type: "text/plain" })] } });
    expect(await screen.findByText(/nota\.txt ficou de fora/)).toBeTruthy();
    expect(campo().value).toBe("");
  });
});

describe("#991 · item 11: atalhos de teclado", () => {
  it("Ctrl+K leva para a busca de conversas", async () => {
    await abrirGiulia();
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    await waitFor(() => expect(document.activeElement?.id).toBe("mensagens-buscar-conversa"));
  });
  it("Alt+↓ abre a conversa de baixo; Alt+↑ volta", async () => {
    await abrirGiulia();
    fireEvent.keyDown(window, { key: "ArrowDown", altKey: true });
    await waitFor(() => expect(naLista("Ana").getAttribute("aria-current")).toBe("true"));
    fireEvent.keyDown(window, { key: "ArrowUp", altKey: true });
    await waitFor(() => expect(naLista("Giulia").getAttribute("aria-current")).toBe("true"));
  });
  it("Ctrl+/ mostra a lista de atalhos; Esc fecha", async () => {
    render(<Mensagens />);
    await screen.findAllByText("Giulia");
    fireEvent.keyDown(window, { key: "/", ctrlKey: true });
    const j = await screen.findByRole("dialog", { name: "Atalhos do teclado" });
    expect(within(j).getByText("Buscar conversa")).toBeTruthy();
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Atalhos do teclado" })).toBeNull());
  });
  it("no Mac a tecla é ⌘; proximaConversa sem nenhuma aberta pega a primeira", () => {
    expect(teclaCtrl("MacIntel")).toBe("⌘");
    expect(teclaCtrl("Win32")).toBe("Ctrl");
    expect(listaDeAtalhos("Ctrl")[0].teclas).toEqual(["Ctrl", "K"]);
    // #991 PR 2 (achado 12): pelos dados da lista (não pelos botões na tela)
    const item = (id: string) => ({ id, tipo: "pessoa" as const, chave: id, titulo: id, avatar: null, ultima: null, naoLidas: 0 });
    expect(proximaConversa([item("a"), item("b")], null, 1)?.id).toBe("a");
    expect(proximaConversa([item("a"), item("b")], null, -1)?.id).toBe("b");
    expect(proximaConversa([], null, 1)).toBeNull();
  });
});
