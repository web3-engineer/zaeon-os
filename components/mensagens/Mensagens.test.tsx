// @vitest-environment jsdom
/**
 * Mensagens (P1) na tela: as duas seções, a busca, abrir um agente sem conversa (cria pelo POST /api/mensagens/agente)
 * e o celular (lista → conversa em tela cheia com voltar). fetch mockado; Pusher fora (sem NEXT_PUBLIC_PUSHER_KEY).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";

let celular = false;
vi.mock("@/lib/ui/useIsMobile", () => ({ useIsMobile: () => celular, QUERY_MOBILE: "", QUERY_CELULAR: "", QUERY_CELULAR_DEITADO: "" }));
vi.mock("@/components/study/ChatMarkdown", () => ({ default: ({ text }: any) => <div>{text}</div> }));
vi.mock("@/components/agents/AgentAvatar", () => ({ default: ({ nome }: any) => <span aria-hidden>{nome?.[0]}</span> }));
// Pusher de mentira: conta quantas conexões a conversa abre
const pusher = { criados: 0, desconectados: 0 };
vi.mock("pusher-js", () => ({
  default: class {
    constructor() { pusher.criados++; }
    subscribe() { return { bind() {} }; }
    unsubscribe() {}
    disconnect() { pusher.desconectados++; }
  },
}));

import Mensagens from "./Mensagens";

const EU = "a".repeat(24), GI = "b".repeat(24), CANAL_EX = "e".repeat(24), CANAL_GI = "f".repeat(24);
const lista = {
  agentes: [
    { id: null, tipo: "agente", chave: "aura", titulo: "Aura", avatar: null, ultima: null, naoLidas: 0 },
    { id: null, tipo: "agente", chave: "examiner", titulo: "Examiner", avatar: null, ultima: null, naoLidas: 0 },
  ],
  conversas: [{ id: CANAL_GI, tipo: "pessoa", chave: GI, titulo: "Giulia", avatar: null, ultima: { texto: "oi", em: "2026-11-28T10:00:00.000Z", autorNome: "Giulia" }, naoLidas: 2 }],
};
const detalhe = (id: string, titulo: string) => ({
  canal: { id, titulo, ownerId: EU, acesso: "privado", membros: [], agentes: [], dmCom: null, dmAgente: "examiner" },
  eu: { id: EU, nome: "Eu", avatar: null }, mensagens: [], agentes: [{ agentKey: "examiner", nome: "Examiner", avatarUrl: null }], pessoas: [],
});
let chamadas: { url: string; metodo: string; body?: any }[] = [];
const resp = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });

beforeEach(() => {
  celular = false; chamadas = []; pusher.criados = 0; pusher.desconectados = 0;
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const metodo = init?.method ?? "GET";
    chamadas.push({ url: String(url), metodo, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    const u = String(url);
    if (u.startsWith("/api/mensagens/agente")) return resp(201, { canalId: CANAL_EX });
    if (u.startsWith("/api/mensagens")) return resp(200, lista);
    if (u.includes("/mensagem")) return resp(201, { mensagem: { id: `m${Date.now()}${Math.random()}`, canalId: CANAL_EX, autorTipo: "humano", autorId: EU, texto: JSON.parse(String(init?.body)).texto, mencoes: [], createdAt: new Date().toISOString(), autorNome: "Eu", autorAvatar: null } });
    if (u.includes("/lida")) return resp(200, metodo === "GET" ? { leituras: [] } : { ok: true, lidoAte: new Date().toISOString() });
    if (u.startsWith(`/api/canal/${CANAL_EX}`)) return resp(200, detalhe(CANAL_EX, "Examiner"));
    if (u.startsWith(`/api/canal/${CANAL_GI}`)) return resp(200, { ...detalhe(CANAL_GI, "dm"), canal: { ...detalhe(CANAL_GI, "dm").canal, dmAgente: null, dmCom: GI } });
    return resp(404, {});
  }));
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("<Mensagens />", () => {
  it("mostra as seções 'Seus agentes' e 'Conversas' com o selo de não lidas", async () => {
    render(<Mensagens />);
    expect(await screen.findByText("Seus agentes")).toBeTruthy();
    expect(screen.getByText("Conversas")).toBeTruthy();
    expect(screen.getByText("Giulia")).toBeTruthy();
    expect(screen.getByLabelText("2 não lidas")).toBeTruthy();
  });

  it("a busca filtra as duas seções", async () => {
    render(<Mensagens />);
    await screen.findByText("Aura");
    fireEvent.change(screen.getByPlaceholderText("Buscar conversa"), { target: { value: "exam" } });
    expect(screen.queryByText("Aura")).toBeNull();
    expect(screen.queryByText("Giulia")).toBeNull();
    expect(screen.getByText("Examiner")).toBeTruthy();
  });

  it("abrir um agente sem conversa cria pelo POST e abre a conversa", async () => {
    render(<Mensagens />);
    fireEvent.click(await screen.findByRole("button", { name: /Examiner/ }));
    await waitFor(() => expect(chamadas.some((c) => c.url === "/api/mensagens/agente" && c.metodo === "POST" && c.body?.agentKey === "examiner")).toBe(true));
    expect(await screen.findByPlaceholderText("Mensagem")).toBeTruthy();
    expect(chamadas.some((c) => c.url.startsWith(`/api/canal/${CANAL_EX}`))).toBe(true);
  });

  it("no celular: só a lista; tocar abre só a conversa, com voltar", async () => {
    celular = true;
    render(<Mensagens />);
    fireEvent.click(await screen.findByRole("button", { name: /Giulia/ }));
    expect(await screen.findByPlaceholderText("Mensagem")).toBeTruthy();
    expect(screen.queryByPlaceholderText("Buscar conversa")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    expect(await screen.findByPlaceholderText("Buscar conversa")).toBeTruthy();
  });
});

describe("<Mensagens /> · tempo real e carga", () => {
  it("abrir uma conversa liga o Pusher UMA vez (sem cair e reconectar quando o 'eu' chega)", async () => {
    vi.stubEnv("NEXT_PUBLIC_PUSHER_KEY", "k"); vi.stubEnv("NEXT_PUBLIC_PUSHER_CLUSTER", "sa1");
    render(<Mensagens />);
    fireEvent.click(await screen.findByRole("button", { name: /Giulia/ }));
    await screen.findByPlaceholderText("Mensagem");
    await new Promise((r) => setTimeout(r, 50));
    expect(pusher.criados).toBe(1);
    expect(pusher.desconectados).toBe(0);
  });
  it("várias mensagens seguidas recarregam a lista uma vez só (não uma por mensagem)", async () => {
    render(<Mensagens />);
    fireEvent.click(await screen.findByRole("button", { name: /Examiner/ }));
    const campo = await screen.findByPlaceholderText("Mensagem");
    await waitFor(() => expect(chamadas.some((c) => c.url.startsWith(`/api/canal/${CANAL_EX}`) && c.metodo === "GET")).toBe(true));
    await new Promise((r) => setTimeout(r, 30));
    const listas = () => chamadas.filter((c) => c.url === "/api/mensagens" && c.metodo === "GET").length;
    const antes = listas();
    for (const t of ["um", "dois", "três"]) {
      fireEvent.change(campo, { target: { value: t } });
      fireEvent.keyDown(campo, { key: "Enter" });
      await waitFor(() => expect(chamadas.filter((c) => c.url.endsWith("/mensagem")).length).toBeGreaterThan(0));
    }
    await waitFor(() => expect(chamadas.filter((c) => c.url.endsWith("/mensagem")).length).toBe(3));
    await new Promise((r) => setTimeout(r, 1700));
    expect(listas() - antes).toBe(1);
  }, 8000);
});

describe("<Mensagens /> · abrir de outra tela (P2)", () => {
  it("pedido pendente pra Aura: abre a conversa com o texto já escrito; trocar de conversa limpa o texto", async () => {
    sessionStorage.setItem("zaeon.mensagens.abrir", JSON.stringify({ agentKey: "aura", texto: "Quero pedir um estudo sobre " }));
    render(<Mensagens />);
    await waitFor(() => expect(chamadas.some((c) => c.url === "/api/mensagens/agente" && c.body?.agentKey === "aura")).toBe(true));
    const campo = (await screen.findByPlaceholderText("Mensagem")) as HTMLTextAreaElement;
    expect(campo.value).toBe("Quero pedir um estudo sobre ");
    expect(sessionStorage.getItem("zaeon.mensagens.abrir")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Giulia/ }));
    await waitFor(() => expect(chamadas.some((c) => c.url.startsWith(`/api/canal/${CANAL_GI}`))).toBe(true));
    expect(((await screen.findByPlaceholderText("Mensagem")) as HTMLTextAreaElement).value).toBe("");
  });
});

describe("revisão #889 · a escolha da pessoa vence a abertura automática", () => {
  it("abertura automática lenta + a pessoa toca em outra conversa → fica a que ela tocou", async () => {
    let soltar!: () => void;
    let pediuAgente = false;
    const lenta = new Promise<void>((r) => { soltar = r; });
    const base = (globalThis.fetch as any).getMockImplementation();
    (globalThis.fetch as any).mockImplementation(async (url: string, init?: RequestInit) => {
      if (String(url).startsWith("/api/mensagens/agente")) { pediuAgente = true; await lenta; }
      return base(url, init);
    });
    sessionStorage.setItem("zaeon.mensagens.abrir", JSON.stringify({ agentKey: "aura", texto: "Quero pedir um estudo sobre " }));
    render(<Mensagens />);
    await waitFor(() => expect(pediuAgente).toBe(true));
    fireEvent.click(await screen.findByRole("button", { name: /Giulia/ }));
    await waitFor(() => expect(chamadas.some((c) => c.url.startsWith(`/api/canal/${CANAL_GI}`))).toBe(true));
    soltar();
    await new Promise((r) => setTimeout(r, 30));
    expect(chamadas.some((c) => c.url.startsWith(`/api/canal/${CANAL_EX}`))).toBe(false);
  });
});
