// @vitest-environment jsdom
/**
 * #998 PR 2 — na tela: foto (9), arquivos (10), fixada (11), grupo (12), quem leu (13), PDF por cima da conversa (14),
 * toques rápidos (15), prévia só em PDF pequeno (16) e a enquete dentro do balão (18).
 * Aqui não há layout nem PDF de verdade (jsdom): o visual foi visto no navegador, e o teste de verdade fica no doc.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, within, act } from "@testing-library/react";

const ouvintes = vi.hoisted(() => ({}) as Record<string, (d: any) => void>);
vi.mock("@/lib/ui/useIsMobile", () => ({ useIsMobile: () => false, QUERY_MOBILE: "M", QUERY_CELULAR: "C", QUERY_CELULAR_DEITADO: "D" }));
vi.mock("@/components/study/ChatMarkdown", () => ({ default: ({ text }: any) => <div>{text}</div> }));
vi.mock("@/components/agents/AgentAvatar", () => ({ default: ({ nome }: any) => <span>{nome?.[0]}</span> }));
vi.mock("pusher-js", () => ({ default: class { subscribe() { return { bind(ev: string, f: any) { ouvintes[ev] = f; }, unbind() {} }; } unsubscribe() {} disconnect() {} } }));
vi.mock("@/lib/mensagens/pdfjs", () => ({ carregarPdfjs: async () => ({ getDocument: () => ({ promise: Promise.reject(new Error("sem pdf")), destroy: async () => undefined }) }) }));
vi.mock("@/lib/mensagens/prepararFoto", () => ({ prepararFoto: async (f: File) => ({ arquivo: new File(["j"], "lousa.jpg", { type: "image/jpeg" }), largura: 800, altura: 600 }) }));
import Mensagens from "./Mensagens";

const EU = "a".repeat(24), GI = "b".repeat(24), DU = "c".repeat(24), ZE = "9".repeat(24), GRUPO = "e".repeat(24), CANAL = "f".repeat(24);
const M1 = "1".repeat(24), M2 = "2".repeat(24), M3 = "3".repeat(24), PDF = "5".repeat(24), GRANDE = "6".repeat(24), FOTO = "7".repeat(24);
const msg = (id: string, autorId: string, texto: string, extra: any = {}) => ({ id, canalId: GRUPO, autorTipo: "humano", autorId, texto, mencoes: [], createdAt: new Date(Date.now() - 60_000 * (10 - Number(id[0]))).toISOString(), autorNome: autorId === EU ? "Eu" : "Giulia", autorAvatar: null, ...extra });
const st: any = {};
const resp = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });
class XhrFalso {
  static idas: FormData[] = [];
  status = 0; responseText = ""; upload: any = {}; onload: any = null; onerror: any = null; onabort: any = null;
  open() {} abort() { this.onabort?.(); }
  send(c: FormData) { XhrFalso.idas.push(c); this.status = 201; this.responseText = JSON.stringify({ anexo: { id: FOTO, nome: "lousa.jpg", bytes: 9, tipo: "foto", largura: 800, altura: 600 } }); setTimeout(() => this.onload?.(), 0); }
}
beforeEach(() => {
  sessionStorage.clear(); localStorage.clear(); XhrFalso.idas = [];
  for (const k of Object.keys(ouvintes)) delete ouvintes[k];
  Object.assign(st, {
    idas: [], segurar: null, titulo: "Turma", pessoas: [EU, GI, DU], fixada: null, sairam: false,
    msgs: [
      msg(M1, GI, "📎 Resumo.pdf, Livro.pdf", { anexos: [{ id: PDF, nome: "Resumo.pdf", bytes: 480_000, paginas: 3 }, { id: GRANDE, nome: "Livro.pdf", bytes: 13_800_000, paginas: 64 }] }),
      msg(M2, EU, "bora estudar"),
      msg(M3, GI, "📊 Que dia?", { enquete: { pergunta: "Que dia?", opcoes: [{ texto: "sábado", quem: [] }, { texto: "domingo", quem: [] }] } }),
    ],
  });
  vi.stubGlobal("XMLHttpRequest", XhrFalso);
  URL.createObjectURL = vi.fn(() => "blob:foto"); URL.revokeObjectURL = vi.fn();
  const grupo = () => ({ titulo: st.titulo, souAdmin: true, daTurma: false, agentes: [], pessoas: st.pessoas.map((id: string) => ({ id, nome: { [GI]: "Giulia", [DU]: "Duda", [ZE]: "Zé" }[id] ?? "Eu", avatar: null, admin: id === EU })) });
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const p = new URL(String(url), "http://x").pathname, metodo = init?.method ?? "GET", b = init?.body ? JSON.parse(String(init.body)) : null;
    if (metodo !== "GET") st.idas.push([metodo, p, b]);
    if (p === "/api/mensagens") return resp(200, { agentes: [], arquivadas: [], conversas: [
      ...(st.sairam ? [] : [{ id: GRUPO, tipo: "grupo", chave: GRUPO, titulo: st.titulo, avatar: null, ultima: { texto: "x", em: new Date().toISOString(), autorNome: "Giulia" }, naoLidas: 0, membros: [], agentesNoGrupo: [], pessoasNoGrupo: 3 }]),
      { id: CANAL, tipo: "pessoa", chave: GI, titulo: "Giulia", avatar: null, ultima: null, naoLidas: 0 },
      { id: M3, tipo: "pessoa", chave: ZE, titulo: "Zé", avatar: null, ultima: null, naoLidas: 0 },
    ] });
    if (p.endsWith("/sair")) { st.sairam = true; return resp(200, { ok: true }); }
    if (p === `/api/mensagens/grupo/${GRUPO}`) { if (b?.titulo) st.titulo = b.titulo; if (b?.adicionar) st.pessoas.push(...b.adicionar); return resp(200, grupo()); }
    if (p.endsWith("/leituras")) return resp(200, { leram: [{ id: GI, nome: "Giulia", avatar: null }], faltam: [{ id: DU, nome: "Duda", avatar: null }] });
    if (p.endsWith("/arquivos")) return resp(200, { pdfs: [{ mensagemId: M1, autorNome: "Giulia", em: new Date().toISOString(), anexo: { id: PDF, nome: "Resumo.pdf", bytes: 480_000 } }], fotos: [], links: [{ mensagemId: M2, autorNome: "Você", em: new Date().toISOString(), url: "https://pt.wikipedia.org/wiki/Mitose" }] });
    if (p.endsWith("/fixada")) return resp(200, { fixada: b.mensagemId ? { id: b.mensagemId, texto: "bora estudar", autorNome: "Eu", porId: EU, porNome: "Eu" } : null });
    if (p.endsWith("/reacao") || p.endsWith("/voto")) {
      const m = st.msgs.find((x: any) => p.includes(x.id));
      const foto = p.endsWith("/reacao")
        ? { ...m, reacoes: b.ligar ? [{ emoji: b.emoji, quem: [EU] }] : undefined }
        : { ...m, enquete: { ...m.enquete, opcoes: m.enquete.opcoes.map((o: any, i: number) => ({ ...o, quem: i === b.opcao ? [EU] : [] })) } };
      if (st.segurar) await new Promise<void>((ok) => st.segurar.push(ok));
      return resp(200, { mensagem: foto });
    }
    if (p.endsWith("/mensagem")) return resp(201, { mensagem: msg("8".repeat(24), EU, b.texto || "📷 Foto", { anexos: [{ id: FOTO, nome: "lousa.jpg", bytes: 9, tipo: "foto", largura: 800, altura: 600 }] }) });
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
const bolha = (id: string) => document.querySelector<HTMLElement>(`[data-msg-id="${id}"]`)!;
const menu = (id: string) => { fireEvent.click(within(bolha(id)).getByRole("button", { name: "Ações da mensagem" })); return screen.getByRole("menu", { name: "Ações da mensagem" }); };
const idas = (fim: string) => st.idas.filter((c: any[]) => c[1].endsWith(fim)).map((c: any[]) => c[2]);
const pausa = () => act(async () => { await new Promise((ok) => setTimeout(ok, 5)); });

describe("item 14 · o PDF abre dentro da Zaeon", () => {
  it("tocar abre por cima da conversa; o Esc e o ✕ fecham só o PDF", async () => {
    await abrir();
    const link = within(bolha(M1)).getByRole("link", { name: /Abrir Resumo\.pdf/ });
    expect(link.getAttribute("target")).toBeNull();
    fireEvent.click(link);
    const d = screen.getByRole("dialog", { name: "PDF: Resumo.pdf" });
    expect(within(d).getByRole("link", { name: "Baixar Resumo.pdf" }).getAttribute("href")).toContain("?baixar=1");
    expect(await within(d).findByText("Não deu para abrir o PDF.")).toBeTruthy();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByText("bora estudar")).toBeTruthy();
    fireEvent.click(link);
    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("o ◀ (voltar) fecha só o PDF, e a conversa continua", async () => {
    await abrir();
    fireEvent.click(within(bolha(M1)).getByRole("link", { name: /Abrir Resumo\.pdf/ }));
    await pausa();
    act(() => { window.history.back(); });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByText("bora estudar")).toBeTruthy();
  });
});

it("item 16 · PDF grande fica só no cartão; o pequeno tem prévia, com o sinal de carregando", async () => {
  vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} });
  await abrir();
  expect(document.querySelector(`[data-anexo="${PDF}"] [data-previa-girando]`)).toBeTruthy();
  expect(document.querySelector(`[data-anexo="${GRANDE}"] canvas`)).toBeNull();
  expect(document.querySelector(`[data-anexo="${GRANDE}"]`)!.textContent).toContain("64 páginas");
});

describe("item 15 · o último toque vence", () => {
  it("reagir, tirar, reagir e tirar depressa: a tela mostra o último e o servidor recebe um por vez", async () => {
    await abrir();
    st.segurar = [];
    fireEvent.click(within(menu(M2)).getByRole("button", { name: "Reagir com 👍" }));
    const chip = () => within(bolha(M2)).queryByRole("button", { name: /👍 1/ });
    fireEvent.click(chip()!);
    expect(chip()).toBeNull();
    expect(idas("/reacao")).toEqual([{ emoji: "👍", ligar: true }]);
    st.segurar.shift()(); await pausa(); // a resposta atrasada do 1º toque ("com 👍")
    expect(chip()).toBeNull();
    expect(idas("/reacao")).toEqual([{ emoji: "👍", ligar: true }, { emoji: "👍", ligar: false }]);
    st.segurar.shift()(); await pausa();
    expect(chip()).toBeNull();
    expect(idas("/reacao")).toHaveLength(2);
  });
  it("o voto tirado depressa não volta", async () => {
    await abrir();
    st.segurar = [];
    const op = () => within(bolha(M3)).getByRole("button", { name: /domingo/ });
    fireEvent.click(op()); fireEvent.click(op());
    st.segurar.shift()(); await pausa();
    expect(op().getAttribute("aria-pressed")).toBe("false");
    st.segurar.shift()(); await pausa();
    expect(op().getAttribute("aria-pressed")).toBe("false");
    expect(idas("/voto")).toEqual([{ opcao: 1 }, { opcao: null }]);
  });
});

it("item 18 · a enquete nunca é mais larga que o balão", async () => {
  await abrir();
  const c = document.querySelector("[data-enquete]")!.className;
  expect(c).toContain("max-w-full");
  expect(c).not.toContain("min-w-");
});

describe("item 9 · a foto", () => {
  it("escolher mostra a miniatura, sobe reduzida com as medidas, vai com a legenda e abre grande", async () => {
    await abrir();
    fireEvent.click(screen.getByRole("button", { name: "Anexar" }));
    expect(within(screen.getByRole("menu", { name: "Anexar" })).getAllByRole("menuitem").map((b) => b.textContent?.trim())).toEqual(["Foto", "PDF", "Enquete"]);
    fireEvent.change(document.querySelector("[data-entrada-foto]")!, { target: { files: [new File(["x"], "lousa.png", { type: "image/png" })] } });
    // #1026 PR 2: a foto abre grande por cima da conversa; o ✕ volta, e ela fica na bandeja
    expect(document.querySelector<HTMLImageElement>("[data-foto-previa]")!.getAttribute("src")).toBe("blob:foto");
    fireEvent.click(screen.getByRole("button", { name: "Voltar para a conversa" }));
    expect(document.querySelector<HTMLImageElement>("[data-miniatura]")!.getAttribute("src")).toBe("blob:foto");
    await screen.findByText(/✓ Pronto/);
    expect([XhrFalso.idas[0]!.get("largura"), XhrFalso.idas[0]!.get("altura"), (XhrFalso.idas[0]!.get("arquivo") as File).name]).toEqual(["800", "600", "lousa.jpg"]);
    const campo = document.querySelector<HTMLTextAreaElement>("#mensagens-campo")!;
    fireEvent.change(campo, { target: { value: "o quadro de hoje" } });
    fireEvent.keyDown(campo, { key: "Enter" });
    await waitFor(() => expect(idas("/mensagem")).toEqual([{ texto: "o quadro de hoje", anexos: [FOTO] }]));
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:foto");
    fireEvent.click(await screen.findByRole("link", { name: "Abrir a foto" }));
    expect(within(screen.getByRole("dialog", { name: "Foto: lousa.jpg" })).getByAltText("lousa.jpg")).toBeTruthy();
  });
});

it("item 10 · os arquivos por mês; tocar abre o PDF por cima, e fechar volta para os arquivos", async () => {
  await abrir();
  fireEvent.click(screen.getByRole("button", { name: "Mais opções" }));
  fireEvent.click(screen.getByRole("menuitem", { name: "Arquivos da conversa" }));
  const d = screen.getByRole("dialog", { name: "Arquivos da conversa" });
  fireEvent.click(await within(d).findByRole("button", { name: /Abrir Resumo\.pdf, Giulia/ }));
  expect(screen.getByRole("dialog", { name: "PDF: Resumo.pdf" })).toBeTruthy();
  fireEvent.keyDown(window, { key: "Escape" });
  expect(screen.queryByRole("dialog", { name: "PDF: Resumo.pdf" })).toBeNull();
  expect(screen.getByRole("dialog", { name: "Arquivos da conversa" })).toBeTruthy();
  fireEvent.click(within(d).getByRole("tab", { name: "Fotos" }));
  expect(within(d).getByText("Nenhuma foto nesta conversa ainda.")).toBeTruthy();
  fireEvent.click(within(d).getByRole("tab", { name: "Links" }));
  expect(within(d).getByRole("link", { name: /pt\.wikipedia\.org/ }).getAttribute("href")).toBe("https://pt.wikipedia.org/wiki/Mitose");
});

describe("item 11 · fixar no topo", () => {
  it("fixa pelo menu, a faixa leva à mensagem, e o menu passa a desafixar", async () => {
    await abrir();
    fireEvent.click(within(menu(M2)).getByRole("menuitem", { name: "Fixar no topo" }));
    const faixa = await screen.findByRole("button", { name: "Ir para a mensagem fixada: bora estudar" });
    expect(faixa.textContent).toContain("Fixada por você");
    await waitFor(() => expect(idas("/fixada")).toEqual([{ mensagemId: M2 }]));
    fireEvent.click(faixa);
    expect(vi.mocked(Element.prototype.scrollIntoView).mock.contexts.at(-1)).toBe(bolha(M2));
    fireEvent.click(within(menu(M2)).getByRole("menuitem", { name: "Desafixar do topo" }));
    await waitFor(() => expect(document.querySelector("[data-fixada]")).toBeNull());
  });
  it("chega ao vivo; apagaram a mensagem → a faixa some", async () => {
    vi.stubEnv("NEXT_PUBLIC_PUSHER_KEY", "k"); vi.stubEnv("NEXT_PUBLIC_PUSHER_CLUSTER", "c");
    await abrir();
    await waitFor(() => expect(ouvintes.fixada).toBeTruthy());
    act(() => ouvintes.fixada!({ fixada: { id: M2, texto: "bora estudar", autorNome: "Eu", porId: GI, porNome: "Giulia" } }));
    expect(document.querySelector("[data-fixada]")!.textContent).toContain("Fixada por Giulia");
    act(() => ouvintes["mensagem-mudou"]!({ ...st.msgs[1], texto: "", apagada: true }));
    expect(document.querySelector("[data-fixada]")).toBeNull();
  });
});

describe("item 12 · informações do grupo", () => {
  const info = async () => { fireEvent.click(screen.getByRole("button", { name: "Informações do grupo Turma" })); const d = screen.getByRole("dialog", { name: "Informações do grupo" }); await within(d).findByText("3 pessoas"); return d; };
  it("mostra as pessoas; troca o nome; adiciona um contato que não está nele", async () => {
    await abrir();
    const d = await info();
    expect(within(within(d).getByRole("list", { name: "Pessoas do grupo" })).getAllByRole("listitem").map((l) => l.textContent)).toEqual(["EVocêcriou o grupo", "GGiulia", "DDuda"]);
    fireEvent.click(within(d).getByRole("button", { name: "Trocar o nome do grupo" }));
    fireEvent.change(within(d).getByLabelText("Nome do grupo"), { target: { value: "Biologia" } });
    fireEvent.click(within(d).getByRole("button", { name: "Salvar o nome" }));
    expect(await within(d).findByRole("heading", { name: "Biologia" })).toBeTruthy();
    fireEvent.click(within(d).getByRole("button", { name: "Adicionar pessoa" }));
    const a = screen.getByRole("dialog", { name: "Adicionar pessoas" });
    const opcoes = await within(a).findAllByRole("checkbox");
    expect(opcoes.map((o) => o.textContent)).toEqual(["ZZé"]);
    fireEvent.click(opcoes[0]!);
    fireEvent.click(within(a).getByRole("button", { name: "Adicionar (1)" }));
    expect(await screen.findByText("4 pessoas")).toBeTruthy();
    expect(idas(`/grupo/${GRUPO}`)).toEqual([{ titulo: "Biologia" }, { adicionar: [ZE] }]);
  });
  it("sair pergunta antes; saiu → a conversa fecha e some da lista", async () => {
    await abrir();
    const d = await info();
    fireEvent.click(within(d).getByRole("button", { name: "Sair do grupo" }));
    expect(idas("/sair")).toHaveLength(0);
    fireEvent.click(within(d).getByRole("button", { name: "Sair" }));
    await waitFor(() => expect(screen.queryByText("bora estudar")).toBeNull());
    expect(await screen.findByText("Você não está mais em Turma")).toBeTruthy();
    expect(within(document.querySelector<HTMLElement>("[data-lista-conversas]")!).queryByText("Turma")).toBeNull();
  });
});

it("item 13 · quem leu: só nas minhas mensagens", async () => {
  await abrir();
  expect(within(menu(M1)).queryByRole("menuitem", { name: "Quem leu" })).toBeNull();
  fireEvent.keyDown(window, { key: "Escape" });
  fireEvent.click(within(menu(M2)).getByRole("menuitem", { name: "Quem leu" }));
  const d = screen.getByRole("dialog", { name: "Quem leu" });
  expect(await within(d).findByText(/Lida por 1/)).toBeTruthy();
  expect(within(d).getByText("Ainda não leu")).toBeTruthy();
  expect(within(d).getByText("Duda")).toBeTruthy();
});
