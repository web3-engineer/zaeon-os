// @vitest-environment jsdom
/**
 * #968 PR 2 — as conversas que convidam e o acabamento das Mensagens:
 *   8. boas-vindas quando nenhuma conversa está aberta ("Nova conversa" e "Falar com a Aura");
 *   9. conversa com agente sem mensagens: "Oi! Eu sou a …", o papel e 3 sugestões que enviam ao tocar;
 *  10. conversa com pessoa sem mensagens: "Você e … ainda não conversaram" e "Dizer oi";
 *  11. não lidas em negrito na lista e a linha "N mensagens novas" na conversa;
 *  12. fixar/desafixar no menu ⋮, as fixadas no topo com o alfinete, no máximo 5.
 * E os 8 achados do teste em produção de 14/12: fileira com 5 fotos inteiras, papel e "Grupos" na Nova conversa,
 * "visto" mais curto, papel do agente e membros do grupo no topo, dia por extenso e o voltar com ícone.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, within } from "@testing-library/react";

vi.mock("@/lib/ui/useIsMobile", () => ({ useIsMobile: () => false, QUERY_MOBILE: "", QUERY_CELULAR: "", QUERY_CELULAR_DEITADO: "" }));
vi.mock("@/components/study/ChatMarkdown", () => ({ default: ({ text }: any) => <div>{text}</div> }));
vi.mock("@/components/agents/AgentAvatar", () => ({ default: ({ nome }: any) => <span aria-hidden>{nome?.[0]}</span> }));
vi.mock("pusher-js", () => ({ default: class { subscribe() { return { bind() {} }; } unsubscribe() {} disconnect() {} } }));

import Mensagens from "./Mensagens";
import { separarFixadas, textoDoGrupo, MAX_FIXADAS, TEXTO_LIMITE_FIXADAS, type ItemLista } from "@/lib/mensagens/lista";
import { textoVisto } from "@/lib/mensagens/presenca";
import { rotuloDoDia } from "@/lib/mensagens/agrupar";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { primeiraNova, textoNovas } from "@/lib/mensagens/leitura";
import { apresentacaoDoAgente, sugestoesDoAgente, SUGESTOES_PADRAO, TEXTO_DIZER_OI } from "@/lib/mensagens/conversaVazia";

const EU = "a".repeat(24), GI = "b".repeat(24), AN = "c".repeat(24);
const CANAL_GI = "f".repeat(24), CANAL_AN = "d".repeat(24), GRUPO = "9".repeat(24), CANAL_NINA = "7".repeat(24);
const em = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
const ag = (chave: string, titulo: string, extra: object = {}) => ({ id: null, tipo: "agente", chave, titulo, avatar: null, ultima: null, naoLidas: 0, papel: `papel de ${titulo}`, ...extra });
const msg = (id: string, autorId: string, texto: string, min: number, autorTipo = "humano") => ({ id, canalId: CANAL_GI, autorTipo, autorId, texto, mencoes: [], createdAt: em(min), autorNome: autorId === EU ? "Eu" : "Giulia", autorAvatar: null });

const st: any = {};
const resp = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });
const lista = () => ({
  agentes: [ag("aura", "Aura", { papel: "Estudos, pesquisa e conversa" }), ag("nina", "Nina", { papel: "Caderno, resumos e plano de estudo" })],
  conversas: [
    { id: CANAL_GI, tipo: "pessoa", chave: GI, titulo: "Giulia", avatar: null, ultima: { texto: "Bora revisar?", em: em(1), autorNome: "Giulia" }, naoLidas: 2, vistoEm: em(0) },
    { id: CANAL_AN, tipo: "pessoa", chave: AN, titulo: "Andressa", avatar: null, ultima: null, naoLidas: 0, vistoEm: null },
    { id: GRUPO, tipo: "grupo", chave: GRUPO, titulo: "Turma", avatar: null, ultima: { texto: "oi", em: em(30), autorNome: "Giulia" }, naoLidas: 0, membros: [], ...(st.grupoFixado ? { fixada: true } : {}) },
  ],
});

beforeEach(() => {
  sessionStorage.clear();
  Object.assign(st, { msgs: {}, enviadas: [], fixar: [], fixarStatus: 200, grupoFixado: false });
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u === "/api/mensagens/pessoa") return resp(200, { pessoas: [] });
    if (u === "/api/mensagens/agente") return resp(200, { canalId: CANAL_NINA });
    if (u === "/api/mensagens/fixar") {
      st.fixar.push(JSON.parse(String(init?.body)));
      return st.fixarStatus === 200 ? resp(200, { ok: true }) : resp(st.fixarStatus, { error: TEXTO_LIMITE_FIXADAS });
    }
    if (u.startsWith("/api/mensagens")) return resp(200, lista());
    if (u.includes("/lida")) return resp(200, { leituras: [] });
    const m = u.match(/^\/api\/canal\/([a-f0-9]{24})\/mensagem$/);
    if (m) {
      const b = JSON.parse(String(init?.body));
      st.enviadas.push({ canalId: m[1], texto: b.texto });
      return resp(200, { mensagem: { id: `m${st.enviadas.length}`, canalId: m[1], autorTipo: "humano", autorId: EU, texto: b.texto, mencoes: [], createdAt: new Date().toISOString(), autorNome: "Eu", autorAvatar: null } });
    }
    const c = u.match(/^\/api\/canal\/([a-f0-9]{24})/);
    if (c) return resp(200, { eu: { id: EU, nome: "Eu", avatar: null }, mensagens: u.includes("desde=") ? [] : st.msgs[c[1]] ?? [] });
    return resp(404, {});
  }));
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

/** a linha de uma conversa na lista (fora da fileira de agentes) */
const achaLinha = async (nome: string) => {
  await screen.findAllByText(nome);
  const b = screen.getAllByText(nome).map((e) => e.closest("button")).find((x) => x && x.closest("[data-lista-conversas]") && !x.closest("[data-fileira-agentes]"));
  if (!b) throw new Error("sem linha: " + nome);
  return b;
};
const naFileira = async (nome: string) => {
  await waitFor(() => expect(document.querySelector("[data-fileira-agentes]")).not.toBeNull());
  return within(document.querySelector("[data-fileira-agentes]") as HTMLElement).getByRole("button", { name: new RegExp(`^${nome}`) });
};

describe("#968 PR 2 · 8. boas-vindas", () => {
  it("sem conversa aberta: explica onde a pessoa está e oferece 'Nova conversa' e 'Falar com a Aura'", async () => {
    render(<Mensagens />);
    const bv = await waitFor(() => { const e = document.querySelector("[data-boas-vindas]"); expect(e).not.toBeNull(); return e as HTMLElement; });
    expect(within(bv).getByRole("heading", { name: "Suas conversas moram aqui" })).toBeTruthy();
    expect(within(bv).queryByText(/Escolha uma conversa —/)).toBeNull();
    fireEvent.click(within(bv).getByRole("button", { name: "Nova conversa" }));
    expect(screen.getByRole("dialog", { name: "Nova conversa" })).toBeTruthy();
  });

  it("'Falar com a Aura' abre a conversa com a Aura", async () => {
    render(<Mensagens />);
    fireEvent.click(await screen.findByRole("button", { name: "Falar com a Aura" }));
    const topo = await screen.findByRole("banner");
    expect(within(topo).getByText("Aura")).toBeTruthy();
  });
});

describe("#968 PR 2 · 9. conversa com agente sem mensagens", () => {
  it("o agente se apresenta, diz o papel e tocar numa sugestão envia o texto", async () => {
    render(<Mensagens />);
    fireEvent.click(await naFileira("Nina"));
    expect(await screen.findByRole("heading", { name: "Oi! Eu sou a Nina" })).toBeTruthy();
    expect(screen.getByText("Caderno, resumos e plano de estudo. Por onde começamos?")).toBeTruthy();
    const sugestoes = document.querySelectorAll("[data-sugestao]");
    expect([...sugestoes].map((s) => s.textContent)).toEqual([...sugestoesDoAgente("Nina")]);
    await waitFor(() => expect((sugestoes[0] as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(sugestoes[0]);
    await waitFor(() => expect(st.enviadas).toEqual([{ canalId: CANAL_NINA, texto: sugestoesDoAgente("Nina")[0] }]));
    // a conversa deixa de estar vazia: a mensagem aparece e as sugestões somem
    expect(await screen.findByText(sugestoesDoAgente("Nina")[0])).toBeTruthy();
    expect(document.querySelector("[data-vazia-agente]")).toBeNull();
  });

  it("o artigo e as sugestões de cada agente", () => {
    expect(apresentacaoDoAgente("Aura")).toBe("Oi! Eu sou a Aura");
    expect(apresentacaoDoAgente("Téo")).toBe("Oi! Eu sou o Téo");
    expect(apresentacaoDoAgente("Agente Novo")).toBe("Oi! Eu sou Agente Novo");
    expect(sugestoesDoAgente("Aura")).toEqual(SUGESTOES_PADRAO);
    expect(sugestoesDoAgente("Agente Novo")).toEqual(SUGESTOES_PADRAO);
    for (const n of ["Zenita", "Nina", "Caio", "Téo", "Eiffel", "Noether", "Scholar", "Examiner", "Davi", "Zaeon"]) expect(sugestoesDoAgente(n)).toHaveLength(3);
  });
});

describe("#968 PR 2 · 10. conversa com pessoa sem mensagens", () => {
  it("'Você e Andressa ainda não conversaram' e 'Dizer oi' envia o oi", async () => {
    render(<Mensagens />);
    fireEvent.click(await achaLinha("Andressa"));
    expect(await screen.findByRole("heading", { name: "Você e Andressa ainda não conversaram" })).toBeTruthy();
    expect(screen.queryByText("Nenhuma mensagem ainda.")).toBeNull();
    const oi = screen.getByRole("button", { name: "Dizer oi" });
    await waitFor(() => expect((oi as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(oi);
    await waitFor(() => expect(st.enviadas).toEqual([{ canalId: CANAL_AN, texto: TEXTO_DIZER_OI }]));
  });
});

describe("#968 PR 2 · 11. mensagens não lidas", () => {
  it("na lista, nome e prévia em negrito só quando há mensagem nova", async () => {
    render(<Mensagens />);
    const gi = await achaLinha("Giulia"), an = await achaLinha("Andressa");
    expect(within(gi).getByText("Giulia").className).toMatch(/font-extrabold/);
    expect(gi.querySelector("[data-previa]")!.className).toMatch(/font-semibold/);
    expect(within(an).getByText("Andressa").className).not.toMatch(/font-extrabold/);
  });

  it("na conversa, a linha 'N mensagens novas' antes da primeira não lida; some quando eu respondo", async () => {
    st.msgs[CANAL_GI] = [msg("m1", EU, "Terminei a fase clara!", 30), msg("m2", GI, "Boa! Eu tô na fase escura agora", 10), msg("m3", GI, "Bora revisar a lição de hoje?", 9)];
    render(<Mensagens />);
    fireEvent.click(await achaLinha("Giulia"));
    const linha = await screen.findByRole("separator", { name: "2 mensagens novas" });
    // a linha fica entre a minha e as duas dela
    const rolagem = document.querySelector("[data-conversa-rolagem]")!;
    const texto = rolagem.textContent!;
    expect(texto.indexOf("Terminei a fase clara!")).toBeLessThan(texto.indexOf("2 mensagens novas"));
    expect(texto.indexOf("2 mensagens novas")).toBeLessThan(texto.indexOf("Boa! Eu tô na fase escura agora"));
    expect(linha).toBeTruthy();
    fireEvent.change(screen.getByRole("textbox", { name: "Mensagem" }), { target: { value: "Bora!" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(screen.queryByRole("separator", { name: "2 mensagens novas" })).toBeNull());
  });

  it("primeiraNova: conta de trás para frente, pula as minhas e as do sistema", () => {
    const ms = [
      { id: "1", autorTipo: "humano", autorId: GI }, { id: "2", autorTipo: "humano", autorId: EU },
      { id: "3", autorTipo: "humano", autorId: GI }, { id: "4", autorTipo: "sistema", autorId: GI }, { id: "5", autorTipo: "agente", autorId: "aura" },
    ];
    expect(primeiraNova(ms, EU, 0)).toBeNull();
    expect(primeiraNova(ms, EU, 1)).toBe("5");
    expect(primeiraNova(ms, EU, 2)).toBe("3");
    expect(primeiraNova(ms, EU, 3)).toBe("1");
    expect(primeiraNova(ms, EU, 9)).toBe("1");   // mais não lidas que mensagens carregadas: a linha vai no começo
    expect(textoNovas(1)).toBe("1 mensagem nova");
    expect(textoNovas(3)).toBe("3 mensagens novas");
  });
});

describe("#968 PR 2 · 12. fixar conversas", () => {
  const item = (id: string, min: number, extra: Partial<ItemLista> = {}): ItemLista => ({ id, tipo: "pessoa", chave: id, titulo: id, avatar: null, ultima: { texto: "x", em: em(min), autorNome: "" }, naoLidas: 0, ...extra });

  it("separarFixadas: as fixadas no topo (a mais recente primeiro); a de agente sobe e sai de 'Agentes com conversa'", () => {
    const cvs = [item("A", 1), item("B", 50, { fixada: true }), item("C", 2)];
    const ags = [item("AG", 5, { tipo: "agente", fixada: true }), item("AG2", 3, { tipo: "agente" })];
    const r = separarFixadas(cvs, ags);
    expect(r.conversas.map((i) => i.id)).toEqual(["AG", "B", "A", "C"]);
    expect(r.agentes.map((i) => i.id)).toEqual(["AG2"]);
    expect(MAX_FIXADAS).toBe(5);
  });

  it("a fixada aparece no topo de 'Conversas' com o alfinete", async () => {
    st.grupoFixado = true;
    render(<Mensagens />);
    const turma = await achaLinha("Turma");
    expect(turma.querySelector("[data-fixada]")).not.toBeNull();
    const linhas = [...document.querySelectorAll("[data-lista-conversas] button")].filter((b) => !b.closest("[data-fileira-agentes]") && b.querySelector("[data-previa]"));
    expect(linhas[0]).toBe(turma);
  });

  it("'Fixar conversa' no menu grava, sobe a conversa e vira 'Desafixar'", async () => {
    render(<Mensagens />);
    fireEvent.click(await achaLinha("Turma"));
    await screen.findByRole("banner");
    fireEvent.click(screen.getByRole("button", { name: "Mais opções" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Fixar conversa" }));
    await waitFor(() => expect(st.fixar).toEqual([{ canalId: GRUPO, fixada: true }]));
    await waitFor(async () => expect((await achaLinha("Turma")).querySelector("[data-fixada]")).not.toBeNull());
    fireEvent.click(screen.getByRole("button", { name: "Mais opções" }));
    expect(screen.getByRole("menuitem", { name: "Desafixar" })).toBeTruthy();
  });

  it("no limite: o servidor recusa, a conversa volta ao lugar e aparece o aviso", async () => {
    st.fixarStatus = 409;
    render(<Mensagens />);
    fireEvent.click(await achaLinha("Turma"));
    await screen.findByRole("banner");
    fireEvent.click(screen.getByRole("button", { name: "Mais opções" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Fixar conversa" }));
    expect(await screen.findByText(TEXTO_LIMITE_FIXADAS)).toBeTruthy();
    expect((await achaLinha("Turma")).querySelector("[data-fixada]")).toBeNull();
  });
});


describe("#968 PR 2 · achados de 14/12", () => {
  const muitos = () => ({
    agentes: ["aura", "nina", "zenita", "caio", "teo", "eiffel", "noether"].map((k, i) => ag(k, k[0].toUpperCase() + k.slice(1), i === 6 ? { id: "6".repeat(24), naoLidas: 3, ultima: { texto: "oi", em: em(2), autorNome: "Noether" } } : {})),
    conversas: lista().conversas,
  });

  it("1. a fileira fechada mostra 5 fotos inteiras; a mensagem nova de um agente escondido aparece no 'ver todos'", async () => {
    (fetch as any).mockImplementation(async (url: string) => (String(url).startsWith("/api/mensagens") ? resp(200, muitos()) : resp(200, { eu: { id: EU, nome: "Eu", avatar: null }, mensagens: [] })));
    render(<Mensagens />);
    await waitFor(() => expect(document.querySelectorAll("[data-fileira-agentes] button")).toHaveLength(5));
    const ver = screen.getByRole("button", { name: "ver todos os 7 agentes, 3 não lidas" });
    expect(ver.querySelector("[data-novas-escondidas]")!.textContent).toBe("3");
    fireEvent.click(ver);
    expect(document.querySelectorAll("[data-fileira-agentes] button")).toHaveLength(7);
  });

  it("2 e 3. Nova conversa: o agente mostra o papel; grupos ficam em 'Grupos', fora de 'Seus contatos'", async () => {
    render(<Mensagens />);
    fireEvent.click((await screen.findAllByRole("button", { name: "Nova conversa" }))[0]);
    const janela = screen.getByRole("dialog", { name: "Nova conversa" });
    expect(within(janela).getByText("Estudos, pesquisa e conversa")).toBeTruthy();
    expect(within(janela).queryByText("Agente da Zaeon")).toBeNull();
    const titulos = within(janela).getAllByRole("heading").map((h) => h.textContent);
    expect(titulos).toEqual(expect.arrayContaining(["Seus contatos", "Grupos", "Agentes"]));
    const secaoGrupos = within(janela).getByRole("heading", { name: "Grupos" }).nextElementSibling as HTMLElement;
    expect(within(secaoGrupos).getByText("Turma")).toBeTruthy();
    const secaoContatos = within(janela).getByRole("heading", { name: "Seus contatos" }).nextElementSibling as HTMLElement;
    expect(within(secaoContatos).queryByText("Turma")).toBeNull();
  });

  it("5. o topo da conversa com agente diz o papel, não 'online'", async () => {
    render(<Mensagens />);
    fireEvent.click(await screen.findByRole("button", { name: "Falar com a Aura" }));
    const topo = await screen.findByRole("banner");
    expect(topo.querySelector("[data-status]")!.textContent).toBe("Estudos, pesquisa e conversa");
  });

  it("6. o topo do grupo diz quem está nele", async () => {
    (fetch as any).mockImplementation(async (url: string) => {
      const u = String(url);
      if (u.startsWith("/api/mensagens")) {
        const l = lista();
        l.conversas[2] = { ...l.conversas[2], membros: [{ chave: GI, nome: "Giulia", avatar: null }, { chave: AN, nome: "Andressa", avatar: null }], pessoasNoGrupo: 5 } as any;
        return resp(200, l);
      }
      return resp(200, { eu: { id: EU, nome: "Eu", avatar: null }, mensagens: [] });
    });
    render(<Mensagens />);
    fireEvent.click(await achaLinha("Turma"));
    const topo = await screen.findByRole("banner");
    expect(topo.querySelector("[data-status]")!.textContent).toBe("Você, Giulia, Andressa e mais 2");
  });

  it("6. textoDoGrupo", () => {
    const p = (n: string) => ({ nome: n });
    expect(textoDoGrupo([], 1)).toBe("grupo");
    expect(textoDoGrupo(undefined)).toBe("grupo");
    expect(textoDoGrupo([p("Giulia")], 2)).toBe("Você e Giulia");
    expect(textoDoGrupo([p("Giulia"), p("Rafa")], 3)).toBe("Você, Giulia e Rafa");
    expect(textoDoGrupo([p("Giulia"), p("Rafa")], 4)).toBe("Você, Giulia, Rafa e mais 1");
    expect(textoDoGrupo([p("Giulia")])).toBe("Você e Giulia");
  });

  it("4, 7 e 8: visto mais curto, dia por extenso e o voltar com ícone (pelo código)", () => {
    expect(textoVisto(new Date(2026, 11, 14, 20, 40).toISOString(), new Date(2026, 11, 14, 22, 0))).toBe("visto hoje às 20:40");
    expect(rotuloDoDia(new Date(2026, 10, 27), new Date(2026, 11, 14))).toBe("27 de novembro");
    const conversa = readFileSync(join(process.cwd(), "components/mensagens/Conversa.tsx"), "utf8");
    expect(conversa).toMatch(/aria-label="Voltar"[^\n]*<ChevronLeft/);
    expect(conversa).not.toMatch(/>‹<\/button>/);
  });
});
