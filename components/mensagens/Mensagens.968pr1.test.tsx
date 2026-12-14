// @vitest-environment jsdom
/**
 * #968 PR 1 — os 3 defeitos achados no teste do #963 em produção e a lista nova das Mensagens:
 *   1. o "Voltar" do perfil aberto nas Mensagens volta às Mensagens (com a mesma conversa aberta);
 *   2. aviso do sistema na prévia sem "Você:";
 *   3. a dica "Esc fecha" some no celular;
 *   4. os agentes numa fileira de fotos (com "ver todos"); as conversas com pessoas logo abaixo;
 *   5. o lápis de "Nova conversa" ao lado da busca, fora da rolagem;
 *   6. o agente diz o que faz (papel) em vez de "Conversar";
 *   7. a foto do grupo com 2 membros, em vez do "#".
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
import { AGENTES_NA_FILEIRA } from "./ListaConversas";
import { montarLista, papelDoAgente, membrosDaFoto, type CanalLinha } from "@/lib/mensagens/lista";
import { lembrarConversaAberta, consumirAberturaPendente } from "@/lib/mensagens/abrirConversa";
import { EVT_VER_PERFIL, rotuloVoltarDoPerfil } from "@/lib/perfil/eventos";

const EU = "a".repeat(24), GI = "b".repeat(24), AN = "c".repeat(24), RA = "e".repeat(24);
const CANAL_GI = "f".repeat(24), GRUPO = "9".repeat(24), CANAL_AURA = "7".repeat(24);
const agora = () => new Date().toISOString();
const ag = (chave: string, titulo: string, extra: object = {}) => ({ id: null, tipo: "agente", chave, titulo, avatar: null, ultima: null, naoLidas: 0, papel: `papel de ${titulo}`, ...extra });
const lista = () => ({
  agentes: [
    ag("aura", "Aura", { id: CANAL_AURA, ultima: { texto: "Oi! Por onde começamos?", em: agora(), autorNome: "Aura" }, papel: "Estudos, pesquisa e conversa" }),
    ag("zaeon", "Zaeon"), ag("nina", "Nina"), ag("zenita", "Zenita"), ag("caio", "Caio"), ag("teo", "Téo"), ag("eiffel", "Eiffel"),
  ],
  conversas: [
    { id: CANAL_GI, tipo: "pessoa", chave: GI, titulo: "Giulia", avatar: null, ultima: { texto: "Bora revisar?", em: agora(), autorNome: "Giulia" }, naoLidas: 2, vistoEm: agora() },
    { id: GRUPO, tipo: "grupo", chave: GRUPO, titulo: "zaeon explica", avatar: null, ultima: { texto: "Giulia aceitou o convite e entrou na conversa", em: agora(), autorNome: "" }, naoLidas: 0,
      membros: [{ chave: GI, nome: "Giulia", avatar: null }, { chave: RA, nome: "Rafa", avatar: "/rafa.png" }] },
  ],
});
const resp = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });

beforeEach(() => {
  sessionStorage.clear();
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const u = String(url);
    if (u === "/api/mensagens/pessoa") return resp(200, { pessoas: [] });
    if (u.startsWith("/api/mensagens")) return resp(200, lista());
    if (u.includes("/lida")) return resp(200, { leituras: [] });
    if (u.startsWith("/api/canal/")) return resp(200, { eu: { id: EU, nome: "Eu", avatar: null }, mensagens: [] });
    return resp(404, {});
  }));
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const ler = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const achaFileira = async () => {
  await waitFor(() => expect(document.querySelector("[data-fileira-agentes]")).not.toBeNull());
  return document.querySelector("[data-fileira-agentes]") as HTMLElement;
};
/** a linha de uma conversa na lista (fora da fileira de agentes) */
const achaLinha = async (nome: string) => {
  await screen.findAllByText(nome);
  const b = screen.getAllByText(nome).map((e) => e.closest("button")).find((x) => x && x.closest("[data-lista-conversas]") && !x.closest("[data-fileira-agentes]"));
  if (!b) throw new Error("sem linha: " + nome);
  return b;
};

describe("#968 · 1. o Voltar do perfil", () => {
  it("o texto diz para onde volta", () => {
    expect(rotuloVoltarDoPerfil("mensagens")).toBe("Voltar às Mensagens");
    expect(rotuloVoltarDoPerfil("escritorio")).toBe("Voltar ao escritório");
    expect(rotuloVoltarDoPerfil("qualquer")).toBe("Voltar ao escritório");
  });

  it("'Ver o perfil' nas Mensagens guarda a conversa aberta antes de abrir o perfil", async () => {
    render(<Mensagens />);
    fireEvent.click(await achaLinha("Giulia"));
    await screen.findByRole("banner");
    const ouvido = vi.fn();
    window.addEventListener(EVT_VER_PERFIL, ouvido);
    fireEvent.click(screen.getByRole("button", { name: "Ver o perfil de Giulia" }));
    window.removeEventListener(EVT_VER_PERFIL, ouvido);
    expect((ouvido.mock.calls[0][0] as CustomEvent).detail).toEqual({ userId: GI });
    expect(consumirAberturaPendente()).toEqual({ canalId: CANAL_GI });
  });

  it("ao voltar, as Mensagens montam com a mesma conversa aberta", async () => {
    lembrarConversaAberta(CANAL_GI);
    render(<Mensagens />);
    const topo = await screen.findByRole("banner");
    expect(within(topo).getByText("Giulia")).toBeTruthy();
    expect(sessionStorage.getItem("zaeon.mensagens.abrir")).toBeNull();   // consumido: não reabre de novo
  });

  it("lembrar ignora id inválido; consumir aceita canalId e continua aceitando o pedido por agente", () => {
    lembrarConversaAberta("nao-e-id");
    expect(consumirAberturaPendente()).toBeNull();
    sessionStorage.setItem("zaeon.mensagens.abrir", JSON.stringify({ canalId: "x<script>" }));
    expect(consumirAberturaPendente()).toBeNull();
    sessionStorage.setItem("zaeon.mensagens.abrir", JSON.stringify({ agentKey: "aura" }));
    expect(consumirAberturaPendente()).toEqual({ agentKey: "aura" });
  });

  it("a página lembra de onde o perfil foi aberto e o voltar leva para lá (pelo código)", () => {
    const pagina = ler("app/research-lab/page.tsx");
    expect(pagina).toMatch(/setAbaDoPerfil\(abaAtualRef\.current === "mensagens" \? "mensagens" : "escritorio"\)/);
    expect(pagina).toMatch(/rotuloVoltar=\{rotuloVoltarDoPerfil\(abaDoPerfil\)\} onVoltar=\{\(\) => \{ setPerfilVisitado\(null\); setActiveTab\(abaDoPerfil\); \}\}/);
    const perfil = ler("components/research/EditableProfile.tsx");
    expect(perfil).not.toMatch(/\/> Voltar ao escritório/);   // o texto não é mais fixo
    expect((perfil.match(/\{rotuloVoltar\}/g) ?? []).length).toBe(2);
  });
});

describe("#968 · 2. aviso do sistema na prévia", () => {
  const canal = (o: Partial<CanalLinha>): CanalLinha => ({ id: GRUPO, ownerId: EU, titulo: "zaeon explica", dmCom: null, dmAgente: null, createdAt: new Date(1), updatedAt: new Date(2), ...o });
  const pessoas = new Map([[GI, { nome: "Giulia", avatar: null }], [RA, { nome: "Rafa", avatar: "/rafa.png" }]]);

  it("o aviso do sistema sai sem autor, mesmo quando aponta para mim", () => {
    const l = montarLista({
      eu: EU, canais: [canal({})], naoLidas: new Map(), agentes: [], pessoas,
      ultimas: new Map([[GRUPO, { autorTipo: "sistema", autorId: EU, texto: "Você aceitou o convite e entrou na conversa", createdAt: new Date(3) }]]),
    });
    expect(l.conversas[0].ultima?.autorNome).toBe("");
  });

  it("na tela, o grupo mostra o aviso sem 'Você:' nem nome na frente", async () => {
    render(<Mensagens />);
    expect(await screen.findByText("Giulia aceitou o convite e entrou na conversa")).toBeTruthy();
    expect(screen.queryByText(/: Giulia aceitou o convite/)).toBeNull();
  });
});

describe("#968 · 3. a dica 'Esc fecha'", () => {
  it("só aparece com mouse: escondida no celular e em tela de toque", async () => {
    render(<Mensagens />);
    fireEvent.click((await screen.findAllByRole("button", { name: "Nova conversa" }))[0]);
    const dica = document.querySelector("[data-dica-esc]")!;
    expect(dica.textContent).toBe("Esc fecha");
    expect(dica.className.split(" ")).toEqual(expect.arrayContaining(["hidden", "md:inline", "[@media(hover:none)]:hidden"]));
  });
});

describe("#968 · 4 e 5. a lista nova", () => {
  it("o lápis de Nova conversa fica ao lado da busca, fora da rolagem", async () => {
    render(<Mensagens />);
    const lapis = (await screen.findAllByRole("button", { name: "Nova conversa" }))[0];
    expect(lapis.closest("[data-lista-conversas]")).toBeNull();
    expect(lapis.parentElement!.querySelector('input[aria-label="Buscar conversa"]')).not.toBeNull();
    expect(screen.queryByText("+ Nova conversa")).toBeNull();
    fireEvent.click(lapis);
    expect(screen.getByRole("dialog", { name: "Nova conversa" })).toBeTruthy();
  });

  // #968 PR 2: a fileira fechada mostra só os 5 primeiros, inteiros (antes rolava para o lado e a foto da borda saía cortada)
  it("os agentes ficam numa fileira de 5 fotos inteiras; 'ver todos' mostra todos", async () => {
    render(<Mensagens />);
    const fileira = await achaFileira();
    expect(7).toBeGreaterThan(AGENTES_NA_FILEIRA);
    expect(within(fileira).getAllByRole("button")).toHaveLength(AGENTES_NA_FILEIRA);
    expect(fileira.className).toContain("grid-cols-5");
    expect(fileira.className).not.toContain("overflow-x-auto");
    const verTodos = screen.getByRole("button", { name: /^ver todos os 7 agentes/ });
    expect(verTodos.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(verTodos);
    expect(within(fileira).getAllByRole("button")).toHaveLength(7);
    expect(screen.getByRole("button", { name: "ver menos" }).getAttribute("aria-expanded")).toBe("true");
  });

  it("um clique na foto do agente abre a conversa com ele", async () => {
    render(<Mensagens />);
    const fileira = await achaFileira();
    fireEvent.click(within(fileira).getByRole("button", { name: /^Aura/ }));
    const topo = await screen.findByRole("banner");
    expect(within(topo).getByText("Aura")).toBeTruthy();
  });

  it("com 5 agentes ou menos, não há 'ver todos'", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (String(url).startsWith("/api/mensagens") ? resp(200, { ...lista(), agentes: lista().agentes.slice(0, 3) }) : resp(404, {}))));
    render(<Mensagens />);
    await waitFor(() => expect(document.querySelector("[data-fileira-agentes]")).not.toBeNull());
    expect(screen.queryByRole("button", { name: /^ver todos/ })).toBeNull();
  });

  it("as conversas com pessoas vêm antes dos agentes com conversa", async () => {
    render(<Mensagens />);
    const giulia = await achaLinha("Giulia");
    const titulo = screen.getByRole("heading", { name: "Agentes com conversa" });
    expect(giulia.compareDocumentPosition(titulo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // a Aura (que tem conversa) aparece na fileira e embaixo, com a última mensagem
    const rolagem = document.querySelector("[data-lista-conversas]") as HTMLElement;
    expect(within(rolagem).getByText("Oi! Por onde começamos?")).toBeTruthy();
  });
});

describe("#968 · 6. o agente diz o que faz", () => {
  it("o papel: o do seletor do chat, senão a área, senão a frase da persona sem ponto", () => {
    expect(papelDoAgente({ agentKey: "aura", nome: "Aura", avatarUrl: null })).toBe("Estudos, pesquisa e conversa");
    expect(papelDoAgente({ agentKey: "caio", nome: "Caio", avatarUrl: null, area: "Redação acadêmica", bio: "O redator." })).toBe("Redação acadêmica");
    expect(papelDoAgente({ agentKey: "caio", nome: "Caio", avatarUrl: null, bio: "O redator que estrutura o seu trabalho." })).toBe("O redator que estrutura o seu trabalho");
    expect(papelDoAgente({ agentKey: "x", nome: "X", avatarUrl: null })).toBe("Agente da Zaeon");
  });

  it("a lista leva o papel de cada agente; na tela ele vira o nome acessível e a dica da foto", async () => {
    const l = montarLista({ eu: EU, canais: [], ultimas: new Map(), naoLidas: new Map(), pessoas: new Map(), agentes: [{ agentKey: "aura", nome: "Aura", avatarUrl: null }] });
    expect(l.agentes[0].papel).toBe("Estudos, pesquisa e conversa");
    render(<Mensagens />);
    const fileira = await achaFileira();
    const nina = within(fileira).getByRole("button", { name: /^Nina — papel de Nina/ });
    expect(nina.getAttribute("title")).toBe("papel de Nina");
  });
});

describe("#968 · 7. a foto do grupo", () => {
  it("até 2 membros, sem mim, sem repetir, o dono primeiro", () => {
    expect(membrosDaFoto({ ownerId: EU, membros: [GI, EU, RA, AN] }, EU)).toEqual([GI, RA]);
    expect(membrosDaFoto({ ownerId: GI, membros: [GI, EU] }, EU)).toEqual([GI]);
  });

  it("a lista leva os membros do grupo com nome e foto", () => {
    const l = montarLista({
      eu: EU, ultimas: new Map(), naoLidas: new Map(), agentes: [],
      canais: [{ id: GRUPO, ownerId: EU, titulo: "G", dmCom: null, dmAgente: null, createdAt: new Date(1), updatedAt: new Date(2), membros: [GI, RA] }],
      pessoas: new Map([[GI, { nome: "Giulia", avatar: null }], [RA, { nome: "Rafa", avatar: "/rafa.png" }]]),
    });
    expect(l.conversas[0].membros).toEqual([{ chave: GI, nome: "Giulia", avatar: null }, { chave: RA, nome: "Rafa", avatar: "/rafa.png" }]);
  });

  it("na tela, o grupo mostra as 2 fotos empilhadas em vez do '#'", async () => {
    render(<Mensagens />);
    const grupo = await achaLinha("zaeon explica");
    const foto = grupo.querySelector("[data-avatar-grupo]")!;
    expect(foto).not.toBeNull();
    expect(foto.querySelector('img[src="/rafa.png"]')).not.toBeNull();
    expect(foto.textContent).toContain("G");
    expect(grupo.textContent).not.toContain("#");
  });

  it("grupo com 1 membro: a foto dele com o ícone de grupo no canto (#972: no lugar do '#')", async () => {
    const l = lista();
    l.conversas[1] = { ...l.conversas[1], membros: [{ chave: GI, nome: "Giulia", avatar: null }] } as (typeof l.conversas)[number];
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (String(url).startsWith("/api/mensagens") ? resp(200, l) : resp(404, {}))));
    render(<Mensagens />);
    const grupo = await achaLinha("zaeon explica");
    expect(grupo.querySelector("[data-avatar-grupo] [data-icone-grupo]")).not.toBeNull();
    expect(grupo.textContent).not.toContain("#");
  });
});
