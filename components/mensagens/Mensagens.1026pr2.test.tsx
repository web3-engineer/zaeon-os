// @vitest-environment jsdom
/**
 * #1026 PR 2 — na tela: câmera e galeria (13), a foto grande antes de enviar (14), girar (15), cortar (16), a ordem (17) e
 * remover do grupo (18). Sem layout nem canvas de verdade (jsdom): o visual foi visto no navegador (docs/TESTES_MENSAGENS_1026.md).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, within, act } from "@testing-library/react";

const ouvintes = vi.hoisted(() => ({}) as Record<string, (d: any) => void>);
vi.mock("@/lib/ui/useIsMobile", () => ({ useIsMobile: () => false, QUERY_MOBILE: "M", QUERY_CELULAR: "C", QUERY_CELULAR_DEITADO: "D" }));
vi.mock("@/components/study/ChatMarkdown", () => ({ default: ({ text }: any) => <div>{text}</div> }));
vi.mock("@/components/agents/AgentAvatar", () => ({ default: ({ nome }: any) => <span>{nome?.[0]}</span> }));
vi.mock("pusher-js", () => ({ default: class { subscribe() { return { bind(ev: string, f: any) { ouvintes[ev] = f; }, unbind() {} }; } unsubscribe() {} disconnect() {} } }));
const preparo = vi.hoisted(() => ({ idas: [] as any[], toque: false }));
vi.mock("@/lib/mensagens/prepararFoto", () => ({
  prepararFoto: async (f: File, e?: unknown) => { preparo.idas.push([f.name, e]); return { arquivo: new File(["j"], f.name, { type: "image/jpeg" }), largura: 800, altura: 600 }; },
  fotoInteira: async () => "blob:inteira",
}));
vi.mock("@/lib/ui/autofoco", async () => ({ ...(await vi.importActual<any>("@/lib/ui/autofoco")), telaDeToque: () => preparo.toque }));
import Mensagens from "./Mensagens";

const EU = "a".repeat(24), GI = "b".repeat(24), DU = "c".repeat(24), ZE = "9".repeat(24), GRUPO = "e".repeat(24), CANAL = "f".repeat(24);
const M2 = "2".repeat(24), M3 = "3".repeat(24), FOTO = "7";
const msg = (id: string, autorId: string, texto: string, extra: any = {}) => ({ id, canalId: GRUPO, autorTipo: "humano", autorId, texto, mencoes: [], createdAt: new Date(Date.now() - 60_000 * (10 - Number(id[0]))).toISOString(), autorNome: autorId === EU ? "Eu" : "Giulia", autorAvatar: null, ...extra });
const st: any = {};
const resp = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });
class XhrFalso {
  static idas: FormData[] = [];
  status = 0; responseText = ""; upload: any = {}; onload: any = null; onerror: any = null; onabort: any = null;
  open() {} abort() { this.onabort?.(); }
  send(c: FormData) { XhrFalso.idas.push(c); this.status = 201; this.responseText = JSON.stringify({ anexo: { id: String(FOTO + XhrFalso.idas.length).padStart(24, "0"), nome: "lousa.jpg", bytes: 9, tipo: "foto", largura: 800, altura: 600 } }); setTimeout(() => this.onload?.(), 0); }
}
beforeEach(() => {
  sessionStorage.clear(); localStorage.clear(); XhrFalso.idas = []; preparo.idas = []; preparo.toque = false;
  for (const k of Object.keys(ouvintes)) delete ouvintes[k];
  Object.assign(st, {
    idas: [], titulo: "Turma", pessoas: [EU, GI, DU], fixada: null, sairam: false, removidos: undefined,
    msgs: [
      msg(M2, EU, "bora estudar"),
    ],
  });
  vi.stubGlobal("XMLHttpRequest", XhrFalso);
  URL.createObjectURL = vi.fn(() => "blob:foto"); URL.revokeObjectURL = vi.fn();
  const grupo = () => ({ titulo: st.titulo, souAdmin: true, daTurma: false, agentes: [], pessoas: st.pessoas.map((id: string) => ({ id, nome: { [GI]: "Giulia", [DU]: "Duda", [ZE]: "Zé" }[id] ?? "Eu", avatar: null, admin: id === EU })) });
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const p = new URL(String(url), "http://x").pathname, metodo = init?.method ?? "GET", b = init?.body ? JSON.parse(String(init.body)) : null;
    if (metodo !== "GET") st.idas.push([metodo, p, b]);
    if (p === "/api/mensagens") return resp(200, { agentes: [], arquivadas: [], removidos: st.removidos, conversas: [
      ...(st.sairam ? [] : [{ id: GRUPO, tipo: "grupo", chave: GRUPO, titulo: st.titulo, avatar: null, ultima: { texto: "x", em: new Date().toISOString(), autorNome: "Giulia" }, naoLidas: 0, membros: [], agentesNoGrupo: [], pessoasNoGrupo: 3 }]),
      { id: CANAL, tipo: "pessoa", chave: GI, titulo: "Giulia", avatar: null, ultima: null, naoLidas: 0 },
      { id: M3, tipo: "pessoa", chave: ZE, titulo: "Zé", avatar: null, ultima: null, naoLidas: 0 },
    ] });
    if (p === `/api/mensagens/grupo/${GRUPO}`) { if (b?.titulo) st.titulo = b.titulo; if (b?.remover) st.pessoas = st.pessoas.filter((x: string) => x !== b.remover); return resp(200, grupo()); }
    if (p.endsWith("/mensagem")) return resp(201, { mensagem: msg("8".repeat(24), EU, b.texto || "📷 Foto", { anexos: [{ id: "7".repeat(24), nome: "lousa.jpg", bytes: 9, tipo: "foto", largura: 800, altura: 600 }] }) });
    if (p === `/api/canal/${GRUPO}`) return resp(200, { eu: { id: EU, nome: "Eu", avatar: null }, mensagens: st.msgs, pessoas: [], agentes: [], fixada: st.fixada, antigas: null });
    return resp(200, { mensagens: [], leituras: [] });
  }));
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

const abrir = async () => {
  render(<Mensagens />);
  await screen.findAllByText("Turma");
  fireEvent.click(screen.getAllByText("Turma").map((e) => e.closest("button")).find((b) => b?.closest("[data-lista-conversas]"))!);
  await screen.findByText("bora estudar");
};
const idas = (fim: string) => st.idas.filter((c: any[]) => c[1].endsWith(fim)).map((c: any[]) => c[2]);
const pausa = (ms = 5) => act(async () => { await new Promise((ok) => setTimeout(ok, ms)); });

const arquivo = (nome: string, tipo = "image/jpeg") => new File(["x"], nome, { type: tipo });
const escolher = (...fs: File[]) => fireEvent.change(document.querySelector("[data-entrada-foto]")!, { target: { files: fs } });
const tela = () => screen.queryByRole("region", { name: "Fotos para enviar" });
const miniaturas = () => within(screen.getByRole("list", { name: "Fotos, na ordem em que vão" })).getAllByRole("button");
const id = (n: number) => String("7" + n).padStart(24, "0");
const enviar = (texto = "") => { const campo = document.querySelector<HTMLTextAreaElement>("#mensagens-campo")!; if (texto) fireEvent.change(campo, { target: { value: texto } }); fireEvent.keyDown(campo, { key: "Enter" }); };

describe("item 13 · câmera e galeria", () => {
  it("no celular são dois botões, e a câmera abre a câmera", async () => {
    preparo.toque = true;
    await abrir();
    fireEvent.click(screen.getByRole("button", { name: "Anexar" }));
    expect(within(screen.getByRole("menu", { name: "Anexar" })).getAllByRole("menuitem").map((b) => b.textContent?.trim())).toEqual(["Câmera", "Galeria", "PDF", "Enquete"]);
    const camera = document.querySelector<HTMLInputElement>("[data-entrada-camera]")!;
    expect(camera.getAttribute("capture")).toBe("environment");
    expect(document.querySelector("[data-entrada-foto]")!.hasAttribute("capture")).toBe(false);
    const clique = vi.spyOn(camera, "click");
    fireEvent.click(screen.getByRole("menuitem", { name: "Câmera" }));
    expect(clique).toHaveBeenCalled();
  });
});

describe("itens 14 a 17 · antes de enviar", () => {
  it("abre grande, com a legenda no campo de sempre; enviar fecha", async () => {
    await abrir();
    escolher(arquivo("a.jpg"), arquivo("b.jpg"));
    expect(within(tela()!).getByRole("heading", { name: "Enviar 2 fotos" })).toBeTruthy();
    await waitFor(() => expect(within(tela()!).queryByText(/Preparando|Subindo/)).toBeNull());
    enviar("a lousa");
    await waitFor(() => expect(idas("/mensagem")).toEqual([{ texto: "a lousa", anexos: [id(1), id(2)] }]));
    expect(tela()).toBeNull();
  });
  it("Esc e ◀ voltam para a conversa sem perder as fotos; a miniatura abre de novo", async () => {
    await abrir();
    escolher(arquivo("a.jpg"));
    expect(document.querySelector("[data-miniatura]")).toBeNull();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(tela()).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Ver grande: a.jpg" }));
    expect(tela()).toBeTruthy();
    await pausa();
    act(() => { window.history.back(); });
    await waitFor(() => expect(tela()).toBeNull());
    expect(document.querySelector("[data-miniatura]")).toBeTruthy();
  });
  it("girar duas vezes depressa sobe uma foto só, a de agora, e é ela que vai", async () => {
    await abrir();
    escolher(arquivo("a.jpg"));
    await waitFor(() => expect(XhrFalso.idas).toHaveLength(1));
    const girar = within(tela()!).getByRole("button", { name: "Girar" });
    fireEvent.click(girar); fireEvent.click(girar);
    expect(within(tela()!).getByText("Preparando…")).toBeTruthy();
    await waitFor(() => expect(within(tela()!).queryByText(/Preparando|Subindo/)).toBeNull(), { timeout: 3000 });
    expect(preparo.idas.map((x) => x[1])).toEqual([undefined, { giro: 90 }, { giro: 180 }]);
    expect(XhrFalso.idas).toHaveLength(2);
    enviar();
    await waitFor(() => expect(idas("/mensagem")).toEqual([{ texto: "", anexos: [id(2)] }]));
  });
  it("cortar pelo teclado; cancelar não muda nada; o GIF não gira nem corta", async () => {
    await abrir();
    escolher(arquivo("a.jpg"), arquivo("b.gif", "image/gif"));
    const botao = () => within(tela()!).getByRole("button", { name: "Cortar" }) as HTMLButtonElement;
    fireEvent.click(botao());
    let d = screen.getByRole("dialog", { name: "Cortar a foto" });
    await within(d).findByAltText("A foto inteira");
    fireEvent.keyDown(within(d).getByRole("button", { name: "Lado esquerdo" }), { key: "ArrowRight" });
    fireEvent.click(within(d).getByRole("button", { name: "Cancelar o corte" }));
    expect(tela()).toBeTruthy(); // fechou só o corte
    fireEvent.click(botao());
    d = screen.getByRole("dialog", { name: "Cortar a foto" });
    await within(d).findByAltText("A foto inteira");
    for (let i = 0; i < 5; i++) fireEvent.keyDown(within(d).getByRole("button", { name: "Lado esquerdo" }), { key: "ArrowRight" });
    fireEvent.click(within(d).getByRole("button", { name: "Pronto" }));
    await waitFor(() => expect(preparo.idas).toHaveLength(3));
    const e = preparo.idas.at(-1)[1];
    expect(e.giro).toBe(0); expect(e.corte.x).toBeCloseTo(0.1); expect(e.corte.l).toBeCloseTo(0.9);
    fireEvent.click(miniaturas()[1]!);
    expect(botao().disabled).toBe(true);
  });
  it("a ordem muda no teclado e arrastando, e é a ordem em que vão", async () => {
    await abrir();
    escolher(arquivo("a.jpg"), arquivo("b.jpg"), arquivo("c.jpg"));
    await waitFor(() => expect(within(tela()!).queryByText(/Preparando|Subindo/)).toBeNull());
    fireEvent.keyDown(miniaturas()[0]!, { key: "ArrowRight", ctrlKey: true });
    expect(screen.getByText("Foto 1 foi para o lugar 2 de 3")).toBeTruthy();
    const c = miniaturas()[2]!;
    const ponteiro = (tipo: string, x: number) => { const e = new MouseEvent(tipo, { bubbles: true, clientX: x, button: 0 }); Object.assign(e, { pointerId: 1, pointerType: "touch" }); fireEvent(c, e); };
    ponteiro("pointerdown", 200); ponteiro("pointermove", 60); ponteiro("pointerup", 60); // c vai para o começo
    enviar();
    await waitFor(() => expect(idas("/mensagem")).toEqual([{ texto: "", anexos: [id(3), id(2), id(1)] }]));
  });
  it("tirar a que está grande mostra a do lado; sem nenhuma, volta para a conversa", async () => {
    await abrir();
    escolher(arquivo("a.jpg"), arquivo("b.jpg"));
    fireEvent.click(within(tela()!).getByRole("button", { name: "Tirar esta foto" }));
    expect(miniaturas()).toHaveLength(1);
    expect(within(tela()!).getByRole("button", { name: "Juntar mais uma foto" })).toBeTruthy();
    fireEvent.click(within(tela()!).getByRole("button", { name: "Tirar esta foto" }));
    expect(tela()).toBeNull();
    expect(screen.getByText("bora estudar")).toBeTruthy();
  });
});

describe("item 18 · remover do grupo", () => {
  it("quem criou remove, com confirmação; não a si mesma", async () => {
    await abrir();
    fireEvent.click(screen.getByRole("button", { name: "Informações do grupo Turma" }));
    const d = screen.getByRole("dialog", { name: "Informações do grupo" });
    await within(d).findByText("3 pessoas");
    expect(within(d).getAllByRole("button", { name: /^Remover / })).toHaveLength(2);
    fireEvent.click(within(d).getByRole("button", { name: "Remover Duda do grupo" }));
    fireEvent.click(within(d).getByRole("button", { name: "Cancelar" }));
    expect(st.pessoas).toHaveLength(3);
    fireEvent.click(within(d).getByRole("button", { name: "Remover Duda do grupo" }));
    fireEvent.click(within(within(d).getByRole("group", { name: "Remover Duda do grupo?" })).getByRole("button", { name: "Remover" }));
    await within(d).findByText("2 pessoas");
    expect(idas(GRUPO)).toEqual([{ remover: DU }]);
  });
  it("me removeram com a conversa aberta: ela fecha e o aviso fica até eu fechar", async () => {
    vi.stubEnv("NEXT_PUBLIC_PUSHER_KEY", "k"); vi.stubEnv("NEXT_PUBLIC_PUSHER_CLUSTER", "c");
    await abrir();
    await waitFor(() => expect(ouvintes["membro-removido"]).toBeTruthy());
    st.sairam = true; st.removidos = [{ canalId: GRUPO, titulo: "Turma", por: "Giulia" }];
    act(() => ouvintes["membro-removido"]!({ userId: EU, por: "Giulia" }));
    await waitFor(() => expect(document.querySelector("[data-removido]")?.textContent).toBe("Giulia removeu você do grupo Turma"));
    expect(screen.queryByText("bora estudar")).toBeNull();
    expect(document.querySelector("[data-feito]")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Fechar o aviso do grupo Turma" }));
    expect(document.querySelector("[data-removido]")).toBeNull();
    expect(idas("/removido")).toEqual([{ canalId: GRUPO }]);
  });
  it("me removeram com a Zaeon fechada: o aviso aparece ao abrir as Mensagens", async () => {
    st.sairam = true; st.removidos = [{ canalId: GRUPO, titulo: "Turma", por: "Giulia" }];
    render(<Mensagens />);
    expect(await screen.findByText(/removeu você do grupo/)).toBeTruthy();
  });
});
