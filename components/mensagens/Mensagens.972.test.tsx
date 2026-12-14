// @vitest-environment jsdom
/**
 * #972 — acabamento das Mensagens (achados do teste em produção do #968):
 *   1. fileira sem branco embaixo das fotos;  2. esqueleto enquanto carrega;  3. selo do dia sólido;
 *   4. fileira em ordem fixa e agente marcado num lugar só;  5. grupo com foto do agente ou ícone (sem "#");
 *   6. "ver todos" na cor da Zaeon;  7. lápis da altura da busca;  8. alfinete na cor da Zaeon;  9. "ver todos (N)";
 *  10. prévia curta do aviso de entrada;  11. Nova conversa com "online"/"visto" no lugar de "Contato";
 *  12. o topo do grupo conta os agentes.
 * E 4 achados dos prints dela (14/12): a conversa aberta sem número de não lidas, o balão com teto de 640px, a foto de
 * quem está digitando ao lado dos três pontinhos e o ✓✓ quando o agente já está digitando.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, within } from "@testing-library/react";

vi.mock("@/lib/ui/useIsMobile", () => ({ useIsMobile: () => false, QUERY_MOBILE: "", QUERY_CELULAR: "", QUERY_CELULAR_DEITADO: "" }));
vi.mock("@/components/study/ChatMarkdown", () => ({ default: ({ text }: any) => <div>{text}</div> }));
vi.mock("@/components/agents/AgentAvatar", () => ({ default: ({ nome }: any) => <span data-agent-avatar="" aria-hidden>{nome?.[0]}</span> }));
vi.mock("pusher-js", () => ({ default: class { subscribe() { return { bind() {} }; } unsubscribe() {} disconnect() {} } }));

import Mensagens from "./Mensagens";
import { montarLista, previaDoAviso, textoDoGrupo, type AgenteLinha, type CanalLinha } from "@/lib/mensagens/lista";

const EU = "a".repeat(24), GI = "b".repeat(24), AN = "c".repeat(24), RA = "e".repeat(24);
const CANAL_GI = "f".repeat(24), CANAL_AN = "d".repeat(24), GRUPO = "9".repeat(24), VAZIO = "8".repeat(24), CANAL_NINA = "7".repeat(24);
const em = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
const ag = (chave: string, titulo: string, extra: object = {}) => ({ id: null, tipo: "agente", chave, titulo, avatar: null, ultima: null, naoLidas: 0, papel: `papel de ${titulo}`, ...extra });

const st: any = {};
const resp = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });
const AGENTES = ["Aura", "Nina", "Zaeon", "Caio", "Téo", "Davi", "Eiffel"];
const lista = () => ({
  agentes: AGENTES.map((n) => ag(n.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""), n,
    n === "Nina" ? { id: CANAL_NINA, ultima: { texto: "pronto", em: em(3), autorNome: "Nina" } } : {})),
  conversas: [
    { id: CANAL_GI, tipo: "pessoa", chave: GI, titulo: "Giulia", avatar: null, ultima: { texto: "oi", em: em(1), autorNome: "Giulia" }, naoLidas: 0, vistoEm: em(0), fixada: true },
    { id: CANAL_AN, tipo: "pessoa", chave: AN, titulo: "Andressa", avatar: null, ultima: { texto: "tchau", em: em(5), autorNome: "Você" }, naoLidas: 0, vistoEm: em(60 * 26) },
    { id: GRUPO, tipo: "grupo", chave: GRUPO, titulo: "zaeon explica", avatar: null, ultima: { texto: "Rafa entrou na conversa", em: em(9), autorNome: "" }, naoLidas: 0,
      membros: [{ chave: GI, nome: "Giulia", avatar: null }], pessoasNoGrupo: 2, agentesNoGrupo: [{ chave: "zaeon", nome: "Zaeon", avatar: null }] },
    { id: VAZIO, tipo: "grupo", chave: VAZIO, titulo: "Meu escritório", avatar: null, ultima: null, naoLidas: 0, membros: [], pessoasNoGrupo: 1, agentesNoGrupo: [] },
  ],
});

beforeEach(() => {
  sessionStorage.clear();
  Object.assign(st, { segura: null as null | Promise<void>, vazia: false, msgs: {}, listas: 0, giNaoLidas: 0 });
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u === "/api/mensagens/pessoa") return resp(200, { pessoas: [] });
    if (u.startsWith("/api/mensagens")) {
      if (u === "/api/mensagens" && st.segura) await st.segura;
      if (u === "/api/mensagens") st.listas++;
      const l = lista();
      if (st.giNaoLidas) l.conversas[0] = { ...l.conversas[0], naoLidas: st.giNaoLidas } as (typeof l.conversas)[number];
      return resp(200, st.vazia ? { agentes: [], conversas: [] } : l);
    }
    const enviar = u.match(/^\/api\/canal\/([a-f0-9]{24})\/mensagem$/);
    if (enviar && init?.method === "POST") {
      const b = JSON.parse(String(init.body));
      return resp(200, { mensagem: { id: `m${Date.now()}`, canalId: enviar[1], autorTipo: "humano", autorId: EU, texto: b.texto, mencoes: [], createdAt: new Date().toISOString(), autorNome: "Eu", autorAvatar: null } });
    }
    if (u.includes("/lida")) return resp(200, { leituras: [] });
    const c = u.match(/^\/api\/canal\/([a-f0-9]{24})/);
    if (c) return resp(200, { eu: { id: EU, nome: "Eu", avatar: null }, mensagens: u.includes("desde=") ? [] : st.msgs[c[1]] ?? [] });
    return resp(404, {});
  }));
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const fileira = async () => {
  await waitFor(() => expect(document.querySelector("[data-fileira-agentes]")).not.toBeNull());
  return document.querySelector("[data-fileira-agentes]") as HTMLElement;
};
const achaLinha = async (nome: string) => {
  await screen.findAllByText(nome);
  const b = screen.getAllByText(nome).map((e) => e.closest("button")).find((x) => x && x.closest("[data-lista-conversas]") && !x.closest("[data-fileira-agentes]"));
  if (!b) throw new Error("sem linha: " + nome);
  return b;
};

describe("#972 · 1. fileira sem branco embaixo das fotos", () => {
  it("a moldura branca é flex (o block deixava o espaço da linha do texto embaixo da foto)", async () => {
    render(<Mensagens />);
    const molduras = (await fileira()).querySelectorAll("[data-moldura-foto]");
    expect(molduras.length).toBe(5);
    for (const m of molduras) { expect(m.className).toMatch(/(^| )flex( |$)/); expect(m.className).not.toMatch(/(^| )block( |$)/); }
  });
});

describe("#972 · 2. esqueleto enquanto a lista carrega", () => {
  it("antes da resposta: esqueleto, sem 'Ninguém ainda', e o lugar do 'Falar com a Aura' guardado", async () => {
    let solta!: () => void;
    st.segura = new Promise<void>((r) => { solta = r; });
    render(<Mensagens />);
    expect(await screen.findByRole("status", { name: "Carregando as conversas" })).toBeTruthy();
    expect(screen.queryByText(/Ninguém ainda/)).toBeNull();
    expect(document.querySelector("[data-lugar-aura]")).not.toBeNull();
    solta();
    await fileira();
    expect(screen.queryByRole("status", { name: "Carregando as conversas" })).toBeNull();
    expect(document.querySelector("[data-lugar-aura]")).toBeNull();
    expect(screen.getByRole("button", { name: "Falar com a Aura" })).toBeTruthy();
  });

  it("'Ninguém ainda' só quando a lista chegou vazia", async () => {
    st.vazia = true;
    render(<Mensagens />);
    expect(await screen.findByText(/Ninguém ainda/)).toBeTruthy();
    expect(document.querySelector("[data-carregando]")).toBeNull();
  });
});

describe("#972 · 3. selo do dia sólido", () => {
  it("o 'Hoje' tem fundo sólido e sombra, sem o vidro que deixava a letra aparecer por baixo", async () => {
    st.msgs[CANAL_GI] = [{ id: "m1", canalId: CANAL_GI, autorTipo: "humano", autorId: GI, texto: "oi", mencoes: [], createdAt: em(1), autorNome: "Giulia", autorAvatar: null }];
    render(<Mensagens />);
    fireEvent.click(await achaLinha("Giulia"));
    const selo = await waitFor(() => { const e = document.querySelector("[data-selo-dia]"); expect(e).not.toBeNull(); return e as HTMLElement; });
    expect(selo.textContent).toBe("Hoje");
    expect(selo.className).toContain("bg-white");
    expect(selo.className).toContain("shadow-");
    expect(selo.className).not.toContain("backdrop");
  });
});

describe("#972 · 4. fileira em ordem fixa e agente marcado num lugar só", () => {
  const agentes: AgenteLinha[] = ["nina", "zaeon", "aura", "caio"].map((k) => ({ agentKey: k, nome: k, avatarUrl: null }));
  const dm = (id: string, k: string): CanalLinha => ({ id, ownerId: EU, titulo: k, dmCom: null, dmAgente: k, createdAt: new Date(0), updatedAt: new Date(0) });
  it("a Aura primeiro e depois a ordem dos agentes, mesmo com conversa recente com outro", () => {
    const ultimas = new Map([[ "c1", { autorTipo: "agente", autorId: "caio", texto: "oi", createdAt: new Date() } ]]);
    const l = montarLista({ eu: EU, canais: [dm("c1", "caio")], ultimas, naoLidas: new Map(), agentes, pessoas: new Map() });
    expect(l.agentes.map((a) => a.chave)).toEqual(["aura", "nina", "zaeon", "caio"]);
  });

  it("com a conversa da Nina aberta, só a linha de baixo fica marcada, não a foto da fileira", async () => {
    render(<Mensagens />);
    const linhaNina = await achaLinha("Nina");
    fireEvent.click(linhaNina);
    await waitFor(() => expect(linhaNina.getAttribute("aria-current")).toBe("true"));
    const fotoNina = within(await fileira()).getByRole("button", { name: /^Nina/ });
    expect(fotoNina.getAttribute("aria-current")).toBeNull();
  });

  it("agente sem conversa continua marcado na fileira", async () => {
    render(<Mensagens />);
    const foto = within(await fileira()).getByRole("button", { name: /^Zaeon/ });
    fireEvent.click(foto);
    await waitFor(() => expect(within(document.querySelector("[data-fileira-agentes]") as HTMLElement).getByRole("button", { name: /^Zaeon/ }).getAttribute("aria-current")).toBe("true"));
  });
});

describe("#972 · 5. foto do grupo", () => {
  it("grupo sem ninguém: o ícone de grupo na cor da Zaeon, sem o '#'", async () => {
    render(<Mensagens />);
    const g = await achaLinha("Meu escritório");
    const icone = g.querySelector("[data-icone-grupo]") as HTMLElement;
    expect(icone).not.toBeNull();
    expect(icone.className).toContain("bg-cyan-700");
    expect(g.textContent).not.toContain("#");
  });

  it("grupo com uma pessoa e um agente: as duas fotos empilhadas, o agente junto", async () => {
    render(<Mensagens />);
    const g = await achaLinha("zaeon explica");
    const foto = g.querySelector("[data-avatar-grupo]") as HTMLElement;
    expect(foto).not.toBeNull();
    expect(foto.querySelector("[data-agent-avatar]")).not.toBeNull();
    expect(foto.querySelector("[data-icone-grupo]")).toBeNull();
  });
});

describe("#972 · 6, 7, 8 e 9. cores, tamanhos e o número do 'ver todos'", () => {
  it("'ver todos (7)' na cor da Zaeon", async () => {
    render(<Mensagens />);
    await fileira();
    const b = screen.getByRole("button", { name: /^ver todos os 7 agentes/ });
    expect(b.textContent).toBe("ver todos (7)");
    expect(b.className).toContain("text-cyan-700");
    expect(b.className).not.toContain("text-blue-700");
  });

  it("o lápis e a busca têm a mesma altura (40px)", async () => {
    render(<Mensagens />);
    await fileira();
    expect(screen.getByRole("textbox", { name: "Buscar conversa" }).className).toContain("h-10");
    const lapis = document.querySelector("[data-nova-conversa]") as HTMLElement;
    expect(lapis.className).toContain("h-10 w-10");
    expect(lapis.className).not.toContain("h-11");
  });

  it("o alfinete da fixada fica na cor da Zaeon", async () => {
    render(<Mensagens />);
    const pin = (await achaLinha("Giulia")).querySelector("[data-fixada]") as SVGElement;
    expect(pin.getAttribute("class")).toContain("text-cyan-700");
  });
});

describe("#972 · 10. prévia curta do aviso de entrada", () => {
  it("'… aceitou o convite e entrou na conversa' vira '… entrou na conversa'; o resto não muda", () => {
    expect(previaDoAviso("Rafa aceitou o convite e entrou na conversa")).toBe("Rafa entrou na conversa");
    expect(previaDoAviso("Rafa entrou no escritório")).toBe("Rafa entrou no escritório");
  });

  it("a lista usa a prévia curta só no aviso do sistema", () => {
    const canais: CanalLinha[] = [{ id: "g1", ownerId: EU, titulo: "Turma", dmCom: null, dmAgente: null, createdAt: new Date(0), updatedAt: new Date(0) },
      { id: "g2", ownerId: EU, titulo: "Outra", dmCom: null, dmAgente: null, createdAt: new Date(0), updatedAt: new Date(0) }];
    const ultimas = new Map([
      ["g1", { autorTipo: "sistema", autorId: "", texto: "Rafa aceitou o convite e entrou na conversa", createdAt: new Date() }],
      ["g2", { autorTipo: "humano", autorId: RA, texto: "Rafa aceitou o convite e entrou na conversa", createdAt: new Date() }],
    ]);
    const l = montarLista({ eu: EU, canais, ultimas, naoLidas: new Map(), agentes: [], pessoas: new Map([[RA, { nome: "Rafa", avatar: null }]]) });
    expect(l.conversas.find((c) => c.id === "g1")?.ultima?.texto).toBe("Rafa entrou na conversa");
    expect(l.conversas.find((c) => c.id === "g2")?.ultima?.texto).toBe("Rafa aceitou o convite e entrou na conversa");
  });
});

describe("#972 · 11. Nova conversa sem 'Contato'", () => {
  it("pessoa: 'online' ou 'visto …'; grupo: quem está nele; nada de 'Contato' nem 'Grupo'", async () => {
    render(<Mensagens />);
    await fileira();
    fireEvent.click(document.querySelector("[data-nova-conversa]") as HTMLElement);
    const janela = await screen.findByRole("dialog", { name: "Nova conversa" });
    const sub = (nome: string) => within(janela).getByText(nome).closest("button")!.querySelector("[data-subtitulo]")!.textContent;
    expect(sub("Giulia")).toBe("online");
    expect(sub("Andressa")).toMatch(/^visto (ontem às|em) /);
    expect(sub("zaeon explica")).toBe("Você, Giulia e Zaeon");
    expect(sub("Meu escritório")).toBe("grupo");
    expect(within(janela).queryByText("Contato")).toBeNull();
  });
});

describe("#972 · 12. o topo do grupo conta os agentes", () => {
  it("textoDoGrupo: agentes depois das pessoas, no máximo 3 nomes e o resto em 'mais N'", () => {
    expect(textoDoGrupo([{ nome: "Giulia" }], 2, [{ nome: "Zaeon" }])).toBe("Você, Giulia e Zaeon");
    expect(textoDoGrupo([], 1, [{ nome: "Aura" }])).toBe("Você e Aura");
    expect(textoDoGrupo([{ nome: "Giulia" }, { nome: "Rafa" }], 5, [{ nome: "Zaeon" }, { nome: "Nina" }])).toBe("Você, Giulia, Rafa, Zaeon e mais 3");
    expect(textoDoGrupo([{ nome: "Giulia" }], 2)).toBe("Você e Giulia");
    expect(textoDoGrupo([], 1, [])).toBe("grupo");
  });

  it("montarLista devolve os agentes conhecidos do grupo (chave solta fica de fora)", () => {
    const canais: CanalLinha[] = [{ id: "g1", ownerId: EU, titulo: "Turma", dmCom: null, dmAgente: null, createdAt: new Date(0), updatedAt: new Date(0), agentes: ["zaeon", "sumiu", "zaeon"] }];
    const l = montarLista({ eu: EU, canais, ultimas: new Map(), naoLidas: new Map(), agentes: [{ agentKey: "zaeon", nome: "Zaeon", avatarUrl: "/z.webp" }], pessoas: new Map() });
    expect(l.conversas[0].agentesNoGrupo).toEqual([{ chave: "zaeon", nome: "Zaeon", avatar: "/z.webp" }]);
  });

  it("no topo da conversa do grupo: 'Você, Giulia e Zaeon'", async () => {
    render(<Mensagens />);
    fireEvent.click(await achaLinha("zaeon explica"));
    const topo = await screen.findByRole("banner");
    expect(await within(topo).findByText("Você, Giulia e Zaeon")).toBeTruthy();
  });
});

describe("#972 · achados dos prints de 14/12", () => {
  it("a conversa aberta não volta a mostrar número de não lidas quando a lista recarrega antes do 'li'", async () => {
    st.giNaoLidas = 2;   // o servidor ainda conta 2 (o POST /lida não chegou)
    st.msgs[CANAL_GI] = [{ id: "m1", canalId: CANAL_GI, autorTipo: "humano", autorId: GI, texto: "oi", mencoes: [], createdAt: em(1), autorNome: "Giulia", autorAvatar: null }];
    render(<Mensagens />);
    const linha = await achaLinha("Giulia");
    expect(within(linha).getByLabelText("2 não lidas")).toBeTruthy();
    fireEvent.click(linha);
    const campo = await screen.findByRole("textbox", { name: /mensagem/i });
    const antes = st.listas;
    fireEvent.change(campo, { target: { value: "tudo certo" } });
    fireEvent.keyDown(campo, { key: "Enter" });
    await waitFor(() => expect(st.listas).toBeGreaterThan(antes), { timeout: 4000 });
    await waitFor(() => expect(within(linha).queryByLabelText(/não lidas/)).toBeNull());
  });

  it("o balão vai até 78% da conversa, mas no máximo 640px", async () => {
    st.msgs[CANAL_GI] = [{ id: "m1", canalId: CANAL_GI, autorTipo: "humano", autorId: GI, texto: "oi", mencoes: [], createdAt: em(1), autorNome: "Giulia", autorAvatar: null }];
    render(<Mensagens />);
    fireEvent.click(await achaLinha("Giulia"));
    const balao = await waitFor(() => { const e = document.querySelector("[data-balao]"); expect(e).not.toBeNull(); return e as HTMLElement; });
    expect(balao.className).toContain("max-w-[min(78%,640px)]");
  });

  it("agente digitando: a foto dele ao lado dos três pontinhos e ✓✓ no que eu mandei", async () => {
    st.msgs[CANAL_NINA] = [{ id: "n1", canalId: CANAL_NINA, autorTipo: "agente", autorId: "nina", texto: "pronto", mencoes: [], createdAt: em(3), autorNome: "Nina", autorAvatar: null }];
    render(<Mensagens />);
    fireEvent.click(await achaLinha("Nina"));
    const campo = await screen.findByRole("textbox", { name: /mensagem/i });
    fireEvent.change(campo, { target: { value: "e agora?" } });
    fireEvent.keyDown(campo, { key: "Enter" });
    const bolha = await waitFor(() => { const e = document.querySelector("[data-digitando-bolha]"); expect(e).not.toBeNull(); return e as HTMLElement; });
    expect(bolha.querySelector("[data-foto-digitando] [data-agent-avatar]")).not.toBeNull();
    await waitFor(() => expect(screen.getByLabelText("lida")).toBeTruthy());
  });
});
