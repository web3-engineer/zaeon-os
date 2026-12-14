// @vitest-environment jsdom
/**
 * #963 PR 1 — Mensagens mais claras: a minha bolha em ciano, a foto no topo, avatar colorido para quem não tem foto,
 * "Conversar", o "digitando…" sem repetir o nome e com três pontinhos, o clipe visível, o dia grudado no topo, a lista
 * que esmaece e a "Nova conversa" própria das Mensagens (título, ×, Esc, busca, contatos, convite com resposta ali mesmo).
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
import Bolha from "./Bolha";
import AvatarPessoa from "./AvatarPessoa";
import { textoDoStatus } from "./Conversa";
import { CONVIDA_AGENTE } from "./ListaConversas";
import { pareceEmail } from "./NovaConversa";
import { BOLHA_EU, corDoAvatar } from "@/lib/canal/vidro";

const EU = "a".repeat(24), GI = "b".repeat(24), AN = "c".repeat(24), CANAL_GI = "f".repeat(24), CANAL_AN = "d".repeat(24);
const FOTO = "https://exemplo.test/foto.png";
const lista = {
  agentes: [{ id: null, tipo: "agente", chave: "aura", titulo: "Aura", avatar: null, ultima: null, naoLidas: 0 }],
  conversas: [
    { id: CANAL_GI, tipo: "pessoa", chave: GI, titulo: "Giulia", avatar: FOTO, ultima: { texto: "oi", em: "2026-12-11T10:00:00.000Z", autorNome: "Giulia" }, naoLidas: 0 },
    { id: CANAL_AN, tipo: "pessoa", chave: AN, titulo: "andressa.silva", avatar: null, ultima: null, naoLidas: 0 },
  ],
};
const resp = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });
let convites: any[] = [];
let respostaConvite = resp(201, { convite: { pessoa: { nome: "Carla" } } });

beforeEach(() => {
  convites = []; respostaConvite = resp(201, { convite: { pessoa: { nome: "Carla" } } });
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.startsWith("/api/canal/convites")) { convites.push(JSON.parse(String(init?.body))); return respostaConvite; }
    if (u.startsWith("/api/mensagens")) return resp(200, lista);
    if (u.includes("/lida")) return resp(200, { leituras: [] });
    if (u.startsWith(`/api/canal/${CANAL_GI}`)) return resp(200, { eu: { id: EU, nome: "Eu", avatar: null }, mensagens: [] });
    return resp(404, {});
  }));
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const msg = (autorId: string, texto = "oi") => ({ id: `m-${texto}`, canalId: CANAL_GI, autorTipo: "humano" as const, autorId, texto, mencoes: [], createdAt: "2026-12-11T10:00:00.000Z", autorNome: autorId === EU ? "Eu" : "Giulia", autorAvatar: null });

describe("#963 · a conversa", () => {
  it("a minha bolha é ciano (cor de destaque) e a do outro fica no vidro", () => {
    const { container } = render(<><Bolha m={msg(EU, "minha")} minha primeiraDaSequencia mostrarNome={false} tique="lida" /><Bolha m={msg(GI, "dela")} minha={false} primeiraDaSequencia mostrarNome={false} tique={null} /></>);
    const minha = screen.getByText("minha").closest("div.rounded-2xl")!;
    const dela = screen.getByText("dela").closest("div.rounded-2xl")!;
    expect(minha.className).toContain("bg-cyan-700");
    expect(minha.className.split(" ")).toContain("text-white");   // a bolha renderizada, não só a constante
    expect(BOLHA_EU).toContain("text-white");
    expect(dela.className).not.toContain("bg-cyan-700");
    expect(screen.getByLabelText("lida").className).toContain("text-white");
    expect(container.querySelector("[data-avatar-sem-foto]")).not.toBeNull();
  });

  it("quem não tem foto ganha um avatar colorido, sempre da mesma cor para a mesma pessoa", () => {
    render(<><AvatarPessoa src={null} nome="andressa.silva" chave={AN} tam={40} /><AvatarPessoa src={FOTO} nome="Giulia" chave={GI} tam={40} /></>);
    const sem = document.querySelector("[data-avatar-sem-foto]")!;
    expect(sem.textContent).toBe("A");
    expect(sem.className).toContain(corDoAvatar(AN));
    expect(corDoAvatar(AN)).toBe(corDoAvatar(AN));
    expect(document.querySelector(`img[src="${FOTO}"]`)).not.toBeNull();
  });

  it("'digitando…' não repete o nome na conversa a dois; no grupo diz quem é", () => {
    expect(textoDoStatus("pessoa", false, "Giulia")).toBe("digitando…");
    expect(textoDoStatus("grupo", false, "Giulia")).toBe("Giulia está digitando…");
    expect(textoDoStatus("agente", true, null)).toBe("digitando…");
    expect(textoDoStatus("agente", false, null)).toBe("online");
  });

  it("o topo da conversa mostra a MESMA foto da lista (antes, só a letra) e o clipe tem nome e ícone", async () => {
    render(<Mensagens />);
    fireEvent.click(await screen.findByText("Giulia"));
    const topo = await waitFor(() => document.querySelector("header")!);
    expect(topo.querySelector(`img[src="${FOTO}"]`)).not.toBeNull();
    expect(screen.getByRole("button", { name: "Anexar PDF" }).querySelector("svg")).not.toBeNull();
  });

  // #968: o agente sem conversa fica só na fileira de fotos (o 'Conversar' das linhas virou o papel do agente)
  it("agente sem conversa fica na fileira de fotos (nada de 'Toque' nem 'Conversar' em linha)", async () => {
    render(<Mensagens />);
    const aura = await screen.findByRole("button", { name: /^Aura/ });
    expect(aura.closest("[data-fileira-agentes]")).not.toBeNull();
    expect(screen.queryByText(CONVIDA_AGENTE)).toBeNull();
    expect(screen.queryByText(/Toque para conversar/)).toBeNull();
  });
});

describe("#963 · a 'Nova conversa'", () => {
  const abrirJanela = async () => {
    render(<Mensagens />);
    fireEvent.click((await screen.findAllByRole("button", { name: "Nova conversa" }))[0]);
    return screen.getByRole("dialog", { name: "Nova conversa" });
  };

  it("tem título e ×, o cursor já na busca, e não fala em escritórios", async () => {
    const j = await abrirJanela();
    expect(within(j).getByRole("button", { name: "Fechar" })).toBeTruthy();
    expect(document.activeElement).toBe(within(j).getByLabelText("Buscar pessoa ou digitar e-mail"));
    expect(j.textContent).not.toMatch(/escrit[óo]rio/i);
    expect(j.textContent).toContain("O convite chega no sino da pessoa.");
  });

  it("sem nada digitado sugere os contatos e os agentes; um clique abre a conversa e fecha a janela", async () => {
    const j = await abrirJanela();
    expect(within(j).getByText("Seus contatos")).toBeTruthy();
    expect(within(j).getByText("Agentes")).toBeTruthy();
    fireEvent.click(within(j).getByText("Giulia"));
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(document.querySelector("header")?.textContent).toContain("Giulia"));
  });

  it("fecha no × e no Esc, e o foco volta ao '+ Nova conversa'", async () => {
    let j = await abrirJanela();
    fireEvent.click(within(j).getByRole("button", { name: "Fechar" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getAllByRole("button", { name: "Nova conversa" })[0]);
    j = screen.getByRole("dialog");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(screen.getAllByRole("button", { name: "Nova conversa" })[0]));
  });

  it("e-mail de quem não está na lista: 'Convidar …' e a resposta aparece ali mesmo", async () => {
    const j = await abrirJanela();
    fireEvent.change(within(j).getByLabelText("Buscar pessoa ou digitar e-mail"), { target: { value: "carla@exemplo.test" } });
    expect(within(j).getByText("Convidar carla@exemplo.test")).toBeTruthy();
    fireEvent.click(within(j).getByRole("button", { name: "Convidar" }));
    expect((await within(j).findByRole("status")).textContent).toContain("Convite enviado para Carla");
    expect(convites).toEqual([{ para: "carla@exemplo.test" }]);
    expect(screen.getByRole("dialog")).toBeTruthy();   // não fecha: dá para ler a resposta
  });

  it("se a rota recusar (ninguém com esse e-mail), o aviso aparece em vermelho na janela", async () => {
    respostaConvite = resp(404, { error: "Ninguém com esse e-mail na Zaeon." });
    const j = await abrirJanela();
    fireEvent.change(within(j).getByLabelText("Buscar pessoa ou digitar e-mail"), { target: { value: "ninguem@exemplo.test" } });
    fireEvent.keyDown(within(j).getByLabelText("Buscar pessoa ou digitar e-mail"), { key: "Enter" });
    const alerta = await within(j).findByRole("alert");
    expect(alerta.textContent).toContain("Ninguém com esse e-mail na Zaeon.");
    expect(alerta.className).toContain("text-rose-700");   // vermelho de verdade
  });

  it("já são contatos (fora da lista ou buscado pelo e-mail): abre a conversa que a rota devolveu", async () => {
    respostaConvite = resp(200, { jaContatos: true, dmCanalId: CANAL_GI });
    const j = await abrirJanela();
    fireEvent.change(within(j).getByLabelText("Buscar pessoa ou digitar e-mail"), { target: { value: "giulia@exemplo.test" } });
    fireEvent.click(within(j).getByRole("button", { name: "Convidar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(document.querySelector("header")?.textContent).toContain("Giulia"));
  });

  it("a busca mudou enquanto o convite esperava: a resposta antiga não aparece", async () => {
    let soltar: (v: unknown) => void = () => {};
    respostaConvite = new Promise((r) => { soltar = r; }) as any;
    const j = await abrirJanela();
    const campo = within(j).getByLabelText("Buscar pessoa ou digitar e-mail");
    fireEvent.change(campo, { target: { value: "carla@exemplo.test" } });
    fireEvent.click(within(j).getByRole("button", { name: "Convidar" }));
    fireEvent.change(campo, { target: { value: "bia@exemplo.test" } });
    soltar(resp(201, { convite: { pessoa: { nome: "Carla" } } }));
    await waitFor(() => expect(within(j).getByRole("button", { name: "Convidar" })).toBeTruthy());
    expect(within(j).queryByRole("status")).toBeNull();
  });

  it("o Tab não sai da janela", async () => {
    const j = await abrirJanela();
    const fechar = within(j).getByRole("button", { name: "Fechar" });
    fechar.focus();
    fireEvent.keyDown(window, { key: "Tab", shiftKey: true });
    expect(j.contains(document.activeElement)).toBe(true);
    const focaveis = j.querySelectorAll<HTMLElement>("button:not([disabled]), input");
    focaveis[focaveis.length - 1].focus();
    fireEvent.keyDown(window, { key: "Tab" });
    expect(document.activeElement).toBe(focaveis[0]);
  });

  it("reconhece um e-mail", () => {
    expect(pareceEmail("a@b.co")).toBe(true);
    expect(pareceEmail("Giulia")).toBe(false);
  });
});

describe("#963 · moldura e barra de rolagem (pelo código)", () => {
  const ler = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
  it("barra de rolagem da Zaeon no site todo: fina parada, grossa no hover, sem setinhas, nos dois temas", () => {
    const g = ler("app/globals.css");
    expect(g).toMatch(/\*::-webkit-scrollbar \{ width: 10px; height: 10px; \}/);   // visível, não zero
    expect(g).toMatch(/\*::-webkit-scrollbar-button \{ display: none;/);
    expect(g).toContain(".dark::-webkit-scrollbar-thumb, .dark *::-webkit-scrollbar-thumb {");   // a barra da página também
    expect(g).toMatch(/@supports not selector\(::-webkit-scrollbar\) \{\s*\* \{ scrollbar-width: thin; \}/);   // Firefox
    expect(g).toMatch(/\*::-webkit-scrollbar-thumb \{[^}]*border: 3px solid transparent;[^}]*background-clip: padding-box;/);
    expect(g).toMatch(/\*::-webkit-scrollbar-thumb:hover[^{]*\{[^}]*border-width: 1px;/);
    expect(g).toContain(".dark *::-webkit-scrollbar-thumb {");
  });
  it("tela baixa: o Laboratório sobe e a lista da barra lateral não corta o último ícone", () => {
    const p = ler("app/research-lab/page.tsx");
    const B = "[@media(min-width:768px)_and_(max-height:720px)]";
    expect(p).toContain(`${B}:!pt-[84px]`);
    expect(p).toContain(`${B}:!top-[84px] ${B}:!h-[calc(100vh-108px)]`);
    expect(p).toMatch(/data-lista-barra="" className=\{`[^`]*\[@media\(min-width:768px\)_and_\(max-height:720px\)\]:gap-2/);
    expect(p).toContain("style={ESMAECER_PE}");
    expect(p).toContain('activeTab === "mensagens" ? `px-4 pb-10');
  });
  it("o dia gruda no topo da conversa; a lista e a conversa esmaecem nas bordas", () => {
    const c = ler("components/mensagens/Conversa.tsx");
    expect(c).toContain('data-dia="" className="pointer-events-none sticky top-2');
    expect(c).toContain("style={ESMAECER_BORDAS}");
    expect(ler("components/mensagens/ListaConversas.tsx")).toContain('data-lista-conversas="" className="min-h-0 flex-1 overflow-y-auto px-2 pb-3" style={ESMAECER_BORDAS}');
  });
});
