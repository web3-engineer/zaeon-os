// @vitest-environment jsdom
/**
 * #991 PR 2 — Mensagens: salvar (7), @menção (8), enquete (9), Alt+↑/↓ pela lista (12), PDF que abre (13),
 * apagar várias (16, em Mensagens.991.test), leitor de tela no grupo (18), aviso que não some com o mouse em cima (19),
 * e a página: altura da tela visível (14) e a pílula do Foco (15 e 17).
 * Toques, subida de arquivo e PDF aqui são simulados (jsdom): provam a lógica — o teste de verdade fica no doc.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, within, act } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const tela = vi.hoisted(() => ({ celular: false }));
vi.mock("@/lib/ui/useIsMobile", () => ({
  useIsMobile: () => tela.celular,
  QUERY_MOBILE: "Q_MOBILE", QUERY_CELULAR: "Q_CELULAR", QUERY_CELULAR_DEITADO: "Q_DEITADO",
}));
vi.mock("@/components/study/ChatMarkdown", () => ({ default: ({ text }: any) => <div>{text}</div> }));
vi.mock("@/components/agents/AgentAvatar", () => ({ default: ({ nome }: any) => <span data-agent-avatar="">{nome?.[0]}</span> }));
vi.mock("pusher-js", () => ({ default: class { subscribe() { return { bind() {} }; } unsubscribe() {} disconnect() {} } }));

import Mensagens from "./Mensagens";
import AvisoCurto, { AVISO_CURTO_MS } from "./AvisoCurto";
import { ordemDaLista, proximaConversa } from "./Atalhos";
import { filtrarMencionaveis } from "./PopupMencao";
import {
  comSalva, contarPaginasPdf, detalheDoAnexo, ehPdf, enqueteParaWire, inserirMencao, lerEnquete, mencaoNoCursor, montarEnquete,
  partesComMencao, pessoasMencionadas, porcento, textoDosAnexos, votar, votarNaTela,
} from "@/lib/mensagens/extras";
import { disposicao, nomeSeguro } from "@/lib/mensagens/anexosServidor";
import { trocarMensagem } from "@/lib/mensagens/acoes";

const EU = "a".repeat(24), GI = "b".repeat(24), DU = "c".repeat(24);
const CANAL_GI = "f".repeat(24), GRUPO = "e".repeat(24), CANAL_ANA = "d".repeat(24);
const M1 = "1".repeat(24), M2 = "2".repeat(24), G1 = "3".repeat(24), ANX = "5".repeat(24);
const em = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
const msg = (mid: string, canalId: string, autorId: string, texto: string, min: number, extra: any = {}) =>
  ({ id: mid, canalId, autorTipo: "humano", autorId, texto, mencoes: [], createdAt: em(min), autorNome: autorId === EU ? "Eu" : autorId === GI ? "Giulia" : "Duda", autorAvatar: null, ...extra });

const st: any = {};
const resp = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });
const lista = () => ({
  agentes: [],
  conversas: [
    { id: CANAL_GI, tipo: "pessoa", chave: GI, titulo: "Giulia", avatar: null, ultima: { texto: "oi", em: em(1), autorNome: "Giulia" }, naoLidas: 0 },
    { id: GRUPO, tipo: "grupo", chave: GRUPO, titulo: "Turma", avatar: null, ultima: { texto: "bora", em: em(2), autorNome: "Duda" }, naoLidas: 2, silenciada: true, mencionado: true,
      membros: [{ chave: GI, nome: "Giulia", avatar: null }], agentesNoGrupo: [{ chave: "aura", nome: "Aura", avatar: null }], pessoasNoGrupo: 3 },
    { id: CANAL_ANA, tipo: "pessoa", chave: "9".repeat(24), titulo: "Ana", avatar: null, ultima: { texto: "tchau", em: em(30), autorNome: "Ana" }, naoLidas: 0 },
  ],
  arquivadas: [],
});

class XhrFalso {
  static ultimo: XhrFalso | null = null;
  status = 0; responseText = ""; url = ""; corpo: FormData | null = null;
  upload: { onprogress: ((e: any) => void) | null } = { onprogress: null };
  onload: (() => void) | null = null; onerror: (() => void) | null = null; onabort: (() => void) | null = null;
  open(_m: string, url: string) { this.url = url; }
  send(corpo: FormData) { this.corpo = corpo; XhrFalso.ultimo = this; }
  abort() { this.onabort?.(); }
  terminar(ok = true) {
    this.upload.onprogress?.({ lengthComputable: true, loaded: 50, total: 100 });
    this.status = ok ? 201 : 413;
    this.responseText = JSON.stringify(ok ? { anexo: { id: ANX, nome: "Resumo.pdf", bytes: 480_000, paginas: 3 } } : { error: "O PDF pode ter até 20 MB." });
    this.onload?.();
  }
}

beforeEach(() => {
  sessionStorage.clear(); localStorage.clear();
  tela.celular = false;
  XhrFalso.ultimo = null;
  Object.assign(st, {
    chamadas: [],
    msgsGi: [msg(M1, CANAL_GI, GI, "qual é a prova?", 4), msg(M2, CANAL_GI, EU, "acho que bio", 3)],
    msgsGrupo: [msg(G1, GRUPO, DU, "📊 Que dia?", 5, { enquete: { pergunta: "Que dia?", opcoes: [{ texto: "sábado", quem: [DU] }, { texto: "domingo", quem: [] }] } })],
    salvas: [],
  });
  vi.stubGlobal("XMLHttpRequest", XhrFalso);
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url), metodo = init?.method ?? "GET";
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    if (metodo !== "GET") st.chamadas.push([metodo, u, body]);
    if (u === "/api/mensagens/salvas") return resp(200, { salvas: st.salvas, eu: EU });
    if (u.startsWith("/api/mensagens/pessoa")) return resp(200, { pessoas: [] });
    if (u.startsWith("/api/mensagens")) return resp(200, lista());
    if (u.includes("/lida")) return resp(200, metodo === "POST" ? { ok: true } : { leituras: [] });
    if (u.endsWith("/salvar")) return resp(200, { ok: true, salva: body.salva });
    if (u.endsWith("/voto")) {
      const e = st.msgsGrupo[0].enquete;
      return resp(200, { mensagem: { ...st.msgsGrupo[0], enquete: { ...e, opcoes: e.opcoes.map((o: any, i: number) => ({ ...o, quem: [...o.quem.filter((q: string) => q !== EU), ...(i === body.opcao ? [EU] : [])] })) } } });
    }
    if (u.endsWith("/enquete")) return resp(201, { mensagem: msg("8".repeat(24), GRUPO, EU, `📊 ${body.pergunta}`, 0, { enquete: { pergunta: body.pergunta, opcoes: body.opcoes.map((texto: string) => ({ texto, quem: [] })) } }) });
    const mPost = u.match(/^\/api\/canal\/([a-f0-9]{24})\/mensagem$/);
    if (mPost && metodo === "POST") {
      const anexos = body.anexos ? [{ id: ANX, nome: "Resumo.pdf", bytes: 480_000, paginas: 3 }] : undefined;
      return resp(201, { mensagem: msg("9".repeat(24), mPost[1], EU, body.texto || textoDosAnexos(["Resumo.pdf"]), 0, { ...(anexos ? { anexos } : {}), ...(body.mencionados ? { mencionados: body.mencionados } : {}) }) });
    }
    if (u.startsWith(`/api/canal/${GRUPO}`)) return resp(200, {
      eu: { id: EU, nome: "Eu", avatar: null }, mensagens: u.includes("desde=") ? [] : st.msgsGrupo,
      pessoas: [{ id: EU, nome: "Eu", avatar: null }, { id: GI, nome: "Giulia", avatar: null }, { id: DU, nome: "Duda", avatar: null }],
      agentes: [{ agentKey: "aura", nome: "Aura", avatarUrl: null, ativo: true }],
    });
    if (/^\/api\/canal\/[a-f0-9]{24}/.test(u)) return resp(200, { eu: { id: EU, nome: "Eu", avatar: null }, mensagens: u.includes("desde=") ? [] : u.includes(CANAL_GI) ? st.msgsGi : [] });
    return resp(404, {});
  }));
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers(); });

const naLista = (nome: string) => screen.getAllByText(nome).map((e) => e.closest("button")).find((x) => x?.closest("[data-lista-conversas]"))!;
const abrir = async (nome: string, espera: string) => {
  render(<Mensagens />);
  await screen.findAllByText(nome);
  fireEvent.click(naLista(nome));
  await screen.findByText(espera);
};
const linha = (texto: string) => screen.getAllByText(texto).map((e) => e.closest("[data-msg-id]") as HTMLElement).find(Boolean)!;
const abrirMenu = (texto: string) => {
  fireEvent.click(within(linha(texto)).getByRole("button", { name: "Ações da mensagem" }));
  return screen.getByRole("menu", { name: "Ações da mensagem" });
};
// no grupo o campo é uma "combobox" (a lista do @ sai dele)
const campo = () => document.getElementById("mensagens-campo") as HTMLTextAreaElement;
const chamadas = (fim: string) => st.chamadas.filter((c: any[]) => c[1].endsWith(fim));
const ler = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("#991 PR 2 · item 7: salvar para revisar", () => {
  it("'Salvar' no menu marca a mensagem (🔖) e o menu passa a oferecer 'Tirar dos salvos'", async () => {
    await abrir("Giulia", "qual é a prova?");
    fireEvent.click(within(abrirMenu("qual é a prova?")).getByRole("menuitem", { name: /Salvar/ }));
    await waitFor(() => expect(chamadas("/salvar")).toEqual([["POST", `/api/canal/${CANAL_GI}/mensagem/${M1}/salvar`, { salva: true }]]));
    expect(within(linha("qual é a prova?")).getByRole("img", { name: "salva" })).toBeTruthy();
    expect(await screen.findByText("Salva para revisar")).toBeTruthy();
    fireEvent.click(within(abrirMenu("qual é a prova?")).getByRole("menuitem", { name: /Tirar dos salvos/ }));
    await waitFor(() => expect(chamadas("/salvar").at(-1)[2]).toEqual({ salva: false }));
    expect(within(linha("qual é a prova?")).queryByRole("img", { name: "salva" })).toBeNull();
  });
  it("o 🔖 da lista mostra as salvas com de onde vieram; tocar abre a conversa e vai até ela", async () => {
    st.salvas = [{ ...msg(G1, GRUPO, DU, "📊 Que dia?", 5), salva: true }];
    render(<Mensagens />);
    await screen.findAllByText("Giulia");
    fireEvent.click(screen.getByRole("button", { name: "Mensagens salvas" }));
    const sec = await screen.findByRole("region", { name: "Mensagens salvas" });
    const ir = await within(sec).findByRole("button", { name: /Ir até a mensagem de Duda em Turma/ });
    fireEvent.click(ir);
    await waitFor(() => expect(document.querySelector(`[data-msg-id="${G1}"]`)).toBeTruthy());
    await waitFor(() => expect(Element.prototype.scrollIntoView).toHaveBeenCalled());
  });
  it("sem nenhuma salva, explica como salvar", async () => {
    render(<Mensagens />);
    await screen.findAllByText("Giulia");
    fireEvent.click(screen.getByRole("button", { name: "Mensagens salvas" }));
    expect(await screen.findByText("Nada salvo ainda")).toBeTruthy();
  });
  it("o aviso ao vivo (sem 'salva') não apaga o 🔖 que a tela já sabia", () => {
    const [m] = trocarMensagem([{ id: "x", texto: "a", salva: true }], { id: "x", texto: "b" });
    expect(m).toMatchObject({ texto: "b", salva: true });
    expect(comSalva([{ id: "x", salvaPor: [EU] }, { id: "y", salvaPor: [GI] }], [{ id: "x" }, { id: "y" }], EU)).toEqual([{ id: "x", salva: true }, { id: "y" }]);
  });
});

describe("#991 PR 2 · item 8: @menção no grupo", () => {
  it("'@' abre a lista do grupo (pessoas e agentes); Enter põe '@Nome ' e o envio leva quem foi marcado", async () => {
    await abrir("Turma", "Que dia?");
    fireEvent.change(campo(), { target: { value: "oi @Du", selectionStart: 6 } });
    const lista_ = await screen.findByRole("listbox", { name: "Mencionar alguém" });
    expect(within(lista_).getAllByRole("option").map((o) => o.getAttribute("aria-label"))).toEqual(["Duda, pessoa"]);
    fireEvent.keyDown(campo(), { key: "Enter" });
    expect(campo().value).toBe("oi @Duda ");
    expect(screen.queryByRole("listbox")).toBeNull();
    fireEvent.change(campo(), { target: { value: "oi @Duda bora?" } });
    fireEvent.keyDown(campo(), { key: "Enter" });
    await waitFor(() => expect(chamadas("/mensagem").at(-1)[2]).toEqual({ texto: "oi @Duda bora?", mencionados: [DU] }));
    // o @Duda fica em destaque na bolha
    await waitFor(() => expect(document.querySelector("[data-mencao]")?.textContent).toBe("@Duda"));
  });
  it("só '@' mostra todos (sem eu); ↓ passa; Esc fecha sem enviar", async () => {
    await abrir("Turma", "Que dia?");
    fireEvent.change(campo(), { target: { value: "@", selectionStart: 1 } });
    const l = await screen.findByRole("listbox");
    expect(within(l).getAllByRole("option").map((o) => o.getAttribute("aria-label"))).toEqual(["Giulia, pessoa", "Duda, pessoa", "Aura, agente"]);
    fireEvent.keyDown(campo(), { key: "ArrowDown" });
    expect(within(l).getAllByRole("option")[1]!.getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(campo(), { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(chamadas("/mensagem")).toEqual([]);
  });
  it("na conversa a dois não abre lista", async () => {
    await abrir("Giulia", "qual é a prova?");
    fireEvent.change(campo(), { target: { value: "@Gi", selectionStart: 3 } });
    expect(screen.queryByRole("listbox")).toBeNull();
  });
  it("na lista, o '@' aparece mesmo com o grupo silenciado", async () => {
    render(<Mensagens />);
    await screen.findAllByText("Turma");
    expect(within(naLista("Turma")).getByLabelText("você foi mencionado")).toBeTruthy();
  });
  it("regras: quem conta como marcado, os pedaços em destaque, o @ no cursor", () => {
    const gente = [{ id: GI, nome: "Giulia" }, { id: DU, nome: "Duda" }];
    expect(pessoasMencionadas("@giulia oi", [GI, DU, EU], gente, EU)).toEqual([GI]);
    expect(pessoasMencionadas("oi", "x", gente, EU)).toEqual([]);
    expect(partesComMencao("oi @Duda e @Zé", ["Duda"])).toEqual([{ texto: "oi ", mencao: false }, { texto: "@Duda", mencao: true }, { texto: " e @Zé", mencao: false }]);
    expect(mencaoNoCursor("email@x.com", 11)).toBeNull();
    expect(mencaoNoCursor("oi @gi", 6)).toEqual({ inicio: 3, busca: "gi" });
    expect(inserirMencao("oi @gi tudo", 6, "Giulia")).toEqual({ valor: "oi @Giulia  tudo", cursor: 11 });
    expect(filtrarMencionaveis([{ tipo: "pessoa", id: "1", nome: "Ana Júlia", avatar: null }, { tipo: "pessoa", id: "2", nome: "Júlio", avatar: null }], "ju").map((p) => p.nome)).toEqual(["Júlio", "Ana Júlia"]);
  });
});

describe("#991 PR 2 · item 9: enquete no grupo", () => {
  it("o clipe do grupo abre 'PDF' e 'Enquete'; a enquete vai com pergunta e opções", async () => {
    await abrir("Turma", "Que dia?");
    fireEvent.click(screen.getByRole("button", { name: "Anexar" }));
    fireEvent.click(within(screen.getByRole("menu", { name: "Anexar" })).getByRole("menuitem", { name: /Enquete/ }));
    const d = await screen.findByRole("dialog", { name: "Nova enquete" });
    const enviar = within(d).getByRole("button", { name: "Enviar enquete" }) as HTMLButtonElement;
    expect(enviar.disabled).toBe(true);
    fireEvent.change(within(d).getByLabelText("Pergunta"), { target: { value: "Qual matéria?" } });
    fireEvent.change(within(d).getByLabelText("Opção 1"), { target: { value: "Bio" } });
    fireEvent.change(within(d).getByLabelText("Opção 2"), { target: { value: "Química" } });
    fireEvent.click(within(d).getByRole("button", { name: "Adicionar opção" }));
    expect(within(d).getByLabelText("Opção 3")).toBeTruthy();
    expect(enviar.disabled).toBe(false);
    fireEvent.click(enviar);
    await waitFor(() => expect(chamadas("/enquete")).toEqual([["POST", `/api/canal/${GRUPO}/enquete`, { pergunta: "Qual matéria?", opcoes: ["Bio", "Química"] }]]));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Nova enquete" })).toBeNull());
    expect(await screen.findByRole("group", { name: "Enquete: Qual matéria?" })).toBeTruthy();
  });
  it("tocar numa opção vota (o resultado muda na hora); tocar de novo tira", async () => {
    await abrir("Turma", "Que dia?");
    const e = screen.getByRole("group", { name: "Enquete: Que dia?" });
    expect(within(e).getByRole("button", { name: /sábado: 1 voto, 100%/ })).toBeTruthy();
    fireEvent.click(within(e).getByRole("button", { name: /domingo/ }));
    await waitFor(() => expect(chamadas("/voto")).toEqual([["POST", `/api/canal/${GRUPO}/mensagem/${G1}/voto`, { opcao: 1 }]]));
    await waitFor(() => expect(within(e).getByRole("button", { name: /domingo: 1 voto, 50%, seu voto/ }).getAttribute("aria-pressed")).toBe("true"));
    fireEvent.click(within(e).getByRole("button", { name: /domingo/ }));
    await waitFor(() => expect(chamadas("/voto").at(-1)[2]).toEqual({ opcao: null }));
  });
  it("na conversa a dois o clipe tem Foto e PDF (#998 PR 2), sem Enquete", async () => {
    await abrir("Giulia", "qual é a prova?");
    fireEvent.click(screen.getByRole("button", { name: "Anexar" }));
    expect(within(screen.getByRole("menu", { name: "Anexar" })).getAllByRole("menuitem").map((b) => b.textContent?.trim())).toEqual(["Foto", "PDF"]);
  });
  it("regras: 2 a 10 opções, sem repetir; votar troca e tira", () => {
    expect(montarEnquete("  ", ["a", "b"])).toEqual({ erro: "Escreva a pergunta." });
    expect(montarEnquete("p", ["a", " "])).toEqual({ erro: "Escreva pelo menos 2 opções." });
    expect(montarEnquete("p", ["A", "a"])).toEqual({ erro: "Há duas opções iguais." });
    const e = montarEnquete("p", ["a", "b"]);
    if ("erro" in e) throw new Error();
    const v = votar(votar(e, EU, 0), GI, 1);
    expect(enqueteParaWire(votar(v, EU, 1)).opcoes.map((o) => o.quem)).toEqual([[], [EU, GI].sort((x, y) => (x === EU ? -1 : y === EU ? 1 : 0))]);
    expect(lerEnquete({ pergunta: "p", opcoes: ["a"], votos: { x: 7 } })).toEqual({ pergunta: "p", opcoes: ["a"], votos: {} });
    expect(votarNaTela({ pergunta: "p", opcoes: [{ texto: "a", quem: [EU] }, { texto: "b", quem: [] }] }, EU, 1).opcoes.map((o) => o.quem)).toEqual([[], [EU]]);
    expect(porcento(1, 3)).toBe(33);
    expect(porcento(0, 0)).toBe(0);
  });
});

describe("#991 PR 2 · item 13: PDF que abre (com pessoa e no grupo)", () => {
  const pdf = () => new File(["%PDF-1.4"], "Resumo.pdf", { type: "application/pdf" });
  it("a bandeja mostra o cartão subindo e pronto; sem legenda vai só o PDF; a bolha vira cartão que abre e baixa", async () => {
    await abrir("Giulia", "qual é a prova?");
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [pdf()] } });
    expect(await screen.findByText(/Subindo… 0%/)).toBeTruthy();
    expect(XhrFalso.ultimo!.url).toBe(`/api/canal/${CANAL_GI}/anexo`);
    expect(campo().placeholder).toBe("Adicione uma legenda…");
    act(() => XhrFalso.ultimo!.terminar());
    expect(await screen.findByText("✓ Pronto · 468,8 KB".replace("468,8 KB", "469 KB"))).toBeTruthy();
    fireEvent.keyDown(campo(), { key: "Enter" });
    await waitFor(() => expect(chamadas("/mensagem").at(-1)[2]).toEqual({ texto: "", anexos: [ANX] }));
    const cartao = await waitFor(() => document.querySelector(`[data-anexo="${ANX}"]`) as HTMLElement);
    expect(within(cartao).getByRole("link", { name: "Abrir Resumo.pdf, 3 páginas · 469 KB" }).getAttribute("href")).toBe(`/api/canal/${CANAL_GI}/anexo/${ANX}`);
    expect(within(cartao).getByRole("link", { name: "Baixar Resumo.pdf" }).getAttribute("href")).toBe(`/api/canal/${CANAL_GI}/anexo/${ANX}?baixar=1`);
    // o "📎 Resumo.pdf" automático não aparece embaixo do cartão
    expect(within(linha("Resumo.pdf")).queryByText("📎 Resumo.pdf")).toBeNull();
  });
  it("não subiu: o cartão diz por quê e dá para tentar de novo; o ✕ tira", async () => {
    await abrir("Giulia", "qual é a prova?");
    fireEvent.change(document.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [pdf()] } });
    await screen.findByText(/Subindo…/);
    act(() => XhrFalso.ultimo!.terminar(false));
    expect(await screen.findByText("O PDF pode ter até 20 MB.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo: Resumo.pdf" }));
    expect(await screen.findByText(/Subindo…/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar: Resumo.pdf" }));
    await waitFor(() => expect(document.querySelector("[data-bandeja-anexos]")).toBeNull());
  });
  it("regras: páginas, tamanho, %PDF, nome seguro e o cabeçalho de download", () => {
    const enc = (s: string) => new TextEncoder().encode(s);
    expect(contarPaginasPdf(enc("%PDF /Type /Page /Type/Page /Type /Pages"))).toBe(2);
    expect(ehPdf(enc("%PDF-1.7"))).toBe(true);
    expect(ehPdf(enc("<html>"))).toBe(false);
    expect(detalheDoAnexo({ bytes: 2_400_000, paginas: 12 })).toBe("12 páginas · 2,3 MB");
    expect(detalheDoAnexo({ bytes: 500, paginas: 1 })).toBe("1 página · 1 KB");
    expect(nomeSeguro('a/b"c\u0000.PDF')).toBe("a b c .PDF");
    expect(nomeSeguro("notas")).toBe("notas.pdf");
    expect(disposicao("Aula ção.pdf", true)).toBe(`attachment; filename="Aula cao.pdf"; filename*=UTF-8''${encodeURIComponent("Aula ção.pdf")}`);
  });
});

describe("#991 PR 2 · item 12: Alt+↑/↓ sem a lista na tela", () => {
  it("no celular, com a conversa aberta (a lista não está desenhada), Alt+↓ abre a de baixo", async () => {
    tela.celular = true;
    await abrir("Giulia", "qual é a prova?");
    expect(document.querySelector("[data-lista-conversas]")).toBeNull();
    fireEvent.keyDown(window, { key: "ArrowDown", altKey: true });
    expect(await screen.findByText("Que dia?")).toBeTruthy();
  });
  it("a ordem é a da lista: fixadas, conversas, agentes com conversa; buscando, também as arquivadas", () => {
    const it_ = (id: string, extra: any = {}) => ({ id, tipo: "pessoa" as const, chave: id, titulo: id, avatar: null, ultima: null, naoLidas: 0, ...extra });
    const l = { conversas: [it_("b"), it_("c", { fixada: true })], agentes: [it_("ag", { tipo: "agente", ultima: { texto: "x", em: em(1), autorNome: "x" } })], arquivadas: [it_("arq")] };
    expect(ordemDaLista(l).map((i) => i.id)).toEqual(["c", "b", "ag"]);
    expect(ordemDaLista(l, "a").map((i) => i.id)).toEqual(["ag", "arq"]);
    expect(proximaConversa(ordemDaLista(l), "b", 1)?.id).toBe("ag");
    expect(proximaConversa(ordemDaLista(l), "ag", 1)).toBeNull();
  });
});

describe("#991 PR 2 · item 18: o leitor de tela lê só o nome do grupo", () => {
  it("a foto (com o agente) fica fora do nome da linha", async () => {
    render(<Mensagens />);
    await screen.findAllByText("Turma");
    expect(naLista("Turma").querySelector("[data-agent-avatar]")?.closest("[aria-hidden]")).toBeTruthy();
  });
});

describe("#991 PR 2 · item 19: o aviso curto", () => {
  it("fica 4,5 s; com o mouse em cima não some; saiu, conta de novo", () => {
    vi.useFakeTimers();
    const sumiu = vi.fn();
    render(<AvisoCurto texto="Encaminhada para Ana" onSumir={sumiu} />);
    expect(AVISO_CURTO_MS).toBe(4_500);
    act(() => { vi.advanceTimersByTime(4_000); });
    fireEvent.pointerEnter(screen.getByRole("status"));
    act(() => { vi.advanceTimersByTime(10_000); });
    expect(sumiu).not.toHaveBeenCalled();
    fireEvent.pointerLeave(screen.getByRole("status"));
    act(() => { vi.advanceTimersByTime(4_400); });
    expect(sumiu).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(200); });
    expect(sumiu).toHaveBeenCalledTimes(1);
  });
});

describe("#991 PR 2 · itens 14, 15 e 17: a página", () => {
  const lab = ler("app/research-lab/page.tsx");
  it("14: a altura é a da tela visível (100dvh no estilo; a classe 100vh fica só de reserva)", () => {
    expect(lab).toContain('style={isEmbedded ? undefined : { height: "100dvh" }}');
    expect(lab).not.toContain("h-screen h-[100dvh]");
  });
  it("15: a dica fica DENTRO da pílula, numa linha cinza menor (sem o balão claro)", () => {
    expect(lab).toMatch(/<span data-dica-tela-cheia="" className="text-\[11px\] font-medium text-slate-500 dark:text-slate-400">/);
    expect(lab).not.toContain("dark:bg-white/90 dark:text-slate-900");
  });
  it("17: enquanto a pílula aparece, a tela desce (o cabeçalho não fica coberto); o toque no alto conta ao soltar", () => {
    expect(lab).toContain('paddingTop: saidaVisivel ? (deitado ? 48 : 40) : 0');
    expect(lab).toContain('window.addEventListener("pointerup", toque, { capture: true, passive: true })');
  });
});
