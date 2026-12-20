// @vitest-environment jsdom
/**
 * #963 PR 2 — "online" / "visto por último" (bolinha verde na lista e no topo), as ações do topo (buscar na conversa,
 * ver perfil, silenciar), "Criar grupo" e "Estudam com você" na Nova conversa, e a lista de estudos da barra lateral
 * que segue o tema (item 15).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";

vi.mock("@/lib/ui/useIsMobile", () => ({ useIsMobile: () => false, QUERY_MOBILE: "", QUERY_CELULAR: "", QUERY_CELULAR_DEITADO: "" }));
vi.mock("@/components/study/ChatMarkdown", () => ({ default: ({ text }: any) => <div>{text}</div> }));
vi.mock("@/components/agents/AgentAvatar", () => ({ default: ({ nome }: any) => <span aria-hidden>{nome?.[0]}</span> }));
vi.mock("pusher-js", () => ({ default: class { subscribe() { return { bind() {} }; } unsubscribe() {} disconnect() {} } }));

import Mensagens from "./Mensagens";
import { textoDoStatus, filtrarMensagens } from "./Conversa";
import { EVT_VER_PERFIL } from "@/lib/perfil/eventos";

const EU = "a".repeat(24), GI = "b".repeat(24), AN = "c".repeat(24), BIA = "e".repeat(24);
const CANAL_GI = "f".repeat(24), CANAL_AN = "d".repeat(24), GRUPO = "9".repeat(24), ESTUDO = "8".repeat(24);
const agora = () => new Date().toISOString();
const lista = () => ({
  agentes: [{ id: null, tipo: "agente", chave: "aura", titulo: "Aura", avatar: null, ultima: null, naoLidas: 0 }],
  conversas: [
    { id: CANAL_GI, tipo: "pessoa", chave: GI, titulo: "Giulia", avatar: null, ultima: null, naoLidas: 0, vistoEm: agora() },
    { id: CANAL_AN, tipo: "pessoa", chave: AN, titulo: "Andressa", avatar: null, ultima: null, naoLidas: 3, vistoEm: "2020-01-01T10:00:00.000Z", silenciada: true },
  ],
});
const msgs = [
  { id: "m1", canalId: CANAL_GI, autorTipo: "humano", autorId: GI, texto: "Vamos estudar fotossíntese?", mencoes: [], createdAt: agora(), autorNome: "Giulia", autorAvatar: null },
  { id: "m2", canalId: CANAL_GI, autorTipo: "humano", autorId: EU, texto: "Bora, depois da aula", mencoes: [], createdAt: agora(), autorNome: "Eu", autorAvatar: null },
];
const resp = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });
let chamadas: { url: string; body: any }[] = [];
let respostaSilenciar = resp(200, { ok: true });
/** a rede cai DEPOIS de o servidor gravar o silêncio (a resposta se perde) */
let redeCaiDepoisDeGravar = false, servidorGravou = false;

beforeEach(() => {
  chamadas = []; respostaSilenciar = resp(200, { ok: true }); redeCaiDepoisDeGravar = false; servidorGravou = false;
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    chamadas.push({ url: u, body });
    if (u === "/api/mensagens/silenciar") {
      if (redeCaiDepoisDeGravar) { servidorGravou = true; throw new TypeError("Failed to fetch"); }
      return respostaSilenciar;
    }
    if (u === "/api/mensagens/grupo") return resp(201, { item: { id: GRUPO, tipo: "grupo", chave: GRUPO, titulo: body.titulo, avatar: null, ultima: null, naoLidas: 0 } });
    if (u === "/api/mensagens/pessoa" && init?.method === "POST") return resp(200, { item: { id: "7".repeat(24), tipo: "pessoa", chave: BIA, titulo: "Bia", avatar: null, ultima: null, naoLidas: 0 } });
    if (u === "/api/mensagens/pessoa") return resp(200, { pessoas: [
      { userId: BIA, nome: "Bia", avatar: null, estudoId: ESTUDO, estudo: "Biologia vegetal" },
      { userId: GI, nome: "Giulia", avatar: null, estudoId: ESTUDO, estudo: "Biologia vegetal" },   // já é contato: não repete
    ] });
    if (u.startsWith("/api/mensagens")) {
      const l = lista();
      if (servidorGravou) l.conversas[0] = { ...l.conversas[0], silenciada: true } as (typeof l.conversas)[number];
      return resp(200, l);
    }
    if (u.includes("/lida")) return resp(200, { leituras: [] });
    if (u.startsWith("/api/canal/")) return resp(200, { eu: { id: EU, nome: "Eu", avatar: null }, mensagens: msgs });
    return resp(404, {});
  }));
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const abrirConversa = async (nome: string) => {
  render(<Mensagens />);
  fireEvent.click(await screen.findByRole("button", { name: new RegExp(nome) }));
  return await screen.findByRole("banner");
};

describe("#963 PR 2 · online e visto por último (item 10)", () => {
  it("o texto: online até 3 min; depois, visto por último hoje / ontem / data", () => {
    const base = new Date(2026, 11, 12, 15, 0);
    const iso = (d: Date) => d.toISOString();
    expect(textoDoStatus("pessoa", false, null, iso(new Date(2026, 11, 12, 14, 58)), base)).toBe("online");
    expect(textoDoStatus("pessoa", false, null, iso(new Date(2026, 11, 12, 14, 5)), base)).toBe("visto hoje às 14:05");
    expect(textoDoStatus("pessoa", false, null, iso(new Date(2026, 11, 11, 9, 12)), base)).toBe("visto ontem às 09:12");
    expect(textoDoStatus("pessoa", false, null, iso(new Date(2026, 11, 3, 10, 0)), base)).toBe("visto em 03/12");
    expect(textoDoStatus("pessoa", false, null, null, base)).toBe("");
    expect(textoDoStatus("pessoa", false, "Giulia", iso(base), base)).toBe("digitando…");   // digitando vence
  });

  it("a bolinha verde só em quem está online, na lista e no topo", async () => {
    render(<Mensagens />);
    const gi = await screen.findByRole("button", { name: /Giulia/ });
    const an = screen.getByRole("button", { name: /Andressa/ });
    expect(gi.querySelector("[data-online]")).toBeTruthy();
    expect(an.querySelector("[data-online]")).toBeNull();
    fireEvent.click(gi);
    const topo = await screen.findByRole("banner");
    expect(topo.querySelector("[data-online]")).toBeTruthy();
    expect(topo.querySelector("[data-status]")!.textContent).toBe("online");
  });

  it("quem saiu há tempo: 'visto por último' no topo, sem bolinha", async () => {
    const topo = await abrirConversa("Andressa");
    expect(topo.querySelector("[data-online]")).toBeNull();
    expect(topo.querySelector("[data-status]")!.textContent).toMatch(/^visto em \d{2}\/\d{2}$/);
  });
});

describe("#963 PR 2 · ações do topo (item 11)", () => {
  // #988: a busca não esconde mais as outras mensagens — ela diz "1 de N" e as setas pulam entre os achados
  it("buscar na conversa: acha (sem esconder as outras) e diz qual de quantas; Esc fecha", async () => {
    await abrirConversa("Giulia");
    await screen.findByText("Bora, depois da aula");
    fireEvent.click(screen.getByRole("button", { name: "Buscar na conversa" }));
    const campo = screen.getByRole("textbox", { name: "Buscar nesta conversa" });
    expect(document.activeElement).toBe(campo);
    fireEvent.change(campo, { target: { value: "FOTOSSINTESE" } });   // sem acento, sem maiúscula
    expect(screen.getByText("Vamos estudar fotossíntese?")).toBeTruthy();
    expect(screen.getByText("Bora, depois da aula")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("1 de 1");
    fireEvent.change(campo, { target: { value: "xyz" } });
    expect(screen.getByRole("status").textContent).toBe("Nada encontrado");
    fireEvent.keyDown(campo, { key: "Escape" });
    expect(screen.queryByRole("textbox", { name: "Buscar nesta conversa" })).toBeNull();
    expect(screen.getByText("Bora, depois da aula")).toBeTruthy();
  });

  it("filtrarMensagens não mostra os avisos do sistema e, sem termo, devolve todas", () => {
    const sis = { ...msgs[0], id: "s", autorTipo: "sistema", texto: "Giulia entrou" } as any;
    expect(filtrarMensagens([...msgs, sis] as any, "").length).toBe(3);
    expect(filtrarMensagens([...msgs, sis] as any, "giulia").length).toBe(0);
  });

  it("ver perfil: abre o perfil da pessoa (o mesmo do Escritório)", async () => {
    await abrirConversa("Giulia");
    const ouvido = vi.fn();
    window.addEventListener(EVT_VER_PERFIL, ouvido);
    fireEvent.click(screen.getByRole("button", { name: "Ver o perfil de Giulia" }));
    window.removeEventListener(EVT_VER_PERFIL, ouvido);
    expect((ouvido.mock.calls[0][0] as CustomEvent).detail).toEqual({ userId: GI });
  });

  it("silenciar pelo menu ⋮: grava no servidor e a lista mostra o sino cortado; reativar desfaz", async () => {
    await abrirConversa("Giulia");
    fireEvent.click(screen.getByRole("button", { name: "Mais opções" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Silenciar conversa/ }));
    await waitFor(() => expect(chamadas.find((c) => c.url === "/api/mensagens/silenciar")?.body).toEqual({ canalId: CANAL_GI, silenciada: true }));
    expect(screen.getByRole("button", { name: /Giulia/, current: true }).querySelector("[data-silenciada]")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Mais opções" }));
    expect(screen.getByRole("menuitem", { name: /Reativar notificações/ })).toBeTruthy();
  });

  it("silenciada: o número de não lidas fica cinza, não azul", async () => {
    render(<Mensagens />);
    const selo = await screen.findByLabelText("3 não lidas");
    expect(selo.className).toContain("bg-slate-400/70");
    expect(selo.className).not.toContain("bg-blue-600");
  });

  it("se o servidor recusar o silenciar, volta como estava e avisa", async () => {
    respostaSilenciar = resp(500, {});
    await abrirConversa("Giulia");
    fireEvent.click(screen.getByRole("button", { name: "Mais opções" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Silenciar conversa/ }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Giulia/, current: true }).querySelector("[data-silenciada]")).toBeNull();
  });
  it("a rede caiu mas o servidor gravou: relê a lista e fica silenciada, sem aviso de erro", async () => {
    redeCaiDepoisDeGravar = true;
    await abrirConversa("Giulia");
    const antes = chamadas.filter((c) => c.url === "/api/mensagens").length;
    fireEvent.click(screen.getByRole("button", { name: "Mais opções" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Silenciar conversa/ }));
    await waitFor(() => expect(chamadas.filter((c) => c.url === "/api/mensagens").length).toBeGreaterThan(antes));
    await waitFor(() => expect(screen.getByRole("button", { name: /Giulia/, current: true }).querySelector("[data-silenciada]")).toBeTruthy());
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("#963 PR 2 · Nova conversa: Estudam com você e Criar grupo", () => {
  const abrirJanela = async () => {
    render(<Mensagens />);
    fireEvent.click((await screen.findAllByRole("button", { name: "Nova conversa" }))[0]);
    return screen.getByRole("dialog", { name: "Nova conversa" });
  };

  it("'Estudam com você' mostra quem divide um estudo (sem repetir quem já é contato) e abre a conversa sem convite", async () => {
    const j = await abrirJanela();
    const bia = await within(j).findByRole("button", { name: /Bia.*Biologia vegetal/ });
    expect(within(j).getAllByRole("button", { name: /Giulia/ }).length).toBe(1);   // só em "Seus contatos"
    fireEvent.click(bia);
    await waitFor(() => expect(chamadas.find((c) => c.url === "/api/mensagens/pessoa" && c.body)?.body).toEqual({ userId: BIA, estudoId: ESTUDO }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect((await screen.findByRole("banner")).textContent).toContain("Bia");
  });

  it("Criar grupo: nome + contatos escolhidos → cria e abre o grupo", async () => {
    const j = await abrirJanela();
    fireEvent.click(within(j).getByRole("button", { name: "Criar grupo" }));
    const novo = screen.getByRole("dialog", { name: "Novo grupo" });
    const criar = within(novo).getByRole("button", { name: "Criar grupo" });
    expect((criar as HTMLButtonElement).disabled).toBe(true);   // sem nome e sem ninguém
    expect(document.activeElement).toBe(within(novo).getByRole("textbox", { name: "Nome do grupo" }));
    fireEvent.change(within(novo).getByRole("textbox", { name: "Nome do grupo" }), { target: { value: "Turma de bio" } });
    fireEvent.click(within(novo).getByRole("checkbox", { name: /Giulia/ }));
    fireEvent.click(within(novo).getByRole("checkbox", { name: /Andressa/ }));
    expect(within(novo).getByRole("checkbox", { name: /Giulia/ }).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(within(novo).getByRole("button", { name: "Criar grupo com 2 pessoas" }));
    await waitFor(() => expect(chamadas.find((c) => c.url === "/api/mensagens/grupo")?.body).toEqual({ titulo: "Turma de bio", membros: [GI, AN] }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect((await screen.findByRole("banner")).textContent).toContain("Turma de bio");
  });

  it("no 'Novo grupo', a seta volta para a busca", async () => {
    const j = await abrirJanela();
    fireEvent.click(within(j).getByRole("button", { name: "Criar grupo" }));
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    expect(screen.getByRole("dialog", { name: "Nova conversa" })).toBeTruthy();
  });
});

describe("#963 PR 2 · item 15: a lista de estudos da barra lateral segue o tema", () => {
  const raiz = process.cwd();
  it("sem branco fixo: usa as variáveis da barra lateral, que trocam no claro e no escuro", () => {
    const sala = readFileSync(join(raiz, "components/estudo/SalaEstudos.tsx"), "utf8");
    expect(sala).toContain('const tinta = naSidebar ? "var(--lateral-tinta)" : C.tinta;');
    expect(sala).toContain('const suave = naSidebar ? "var(--lateral-suave)" : C.suave;');
    expect(sala).not.toContain('naSidebar ? "rgba(255,255,255,.75)"');
    expect(sala).toContain('naSidebar ? "z-tema pb-1 pl-2 pr-1"');   // o âmbar do estudo aberto também segue o tema
    const css = readFileSync(join(raiz, "app/globals.css"), "utf8");
    expect(css).toMatch(/:root \{ --lateral-tinta: rgba\(15, 23, 42, 0\.82\);/);   // escuro no claro
    expect(css).toMatch(/\.dark \{ --lateral-tinta: rgba\(255, 255, 255, 0\.75\);/);   // o branco de antes, no escuro
  });
});
