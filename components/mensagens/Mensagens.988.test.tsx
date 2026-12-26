// @vitest-environment jsdom
/**
 * #988 — Mensagens: selo do dia, acabamentos, destacar a mensagem, gestos no celular e encaminhar.
 * Os toques aqui são simulados (jsdom): provam a lógica, não o aparelho — o teste no celular de verdade fica no doc.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, within, act } from "@testing-library/react";
import { SEGURAR_MS, ARRASTAR_RESPONDE_PX, TOQUE_DUPLO_MS } from "./Bolha";
import { CAMPO_MAX_PX, alturaMaxCampo, semAcentoComMapa, textoAchado } from "./Conversa";

vi.mock("@/lib/ui/useIsMobile", () => ({ useIsMobile: () => false, QUERY_MOBILE: "", QUERY_CELULAR: "", QUERY_CELULAR_DEITADO: "" }));
vi.mock("@/components/study/ChatMarkdown", () => ({ default: ({ text }: any) => <div>{text}</div> }));
vi.mock("@/components/agents/AgentAvatar", () => ({ default: ({ nome, decorativa }: any) => <span data-agent-avatar="" data-decorativa={decorativa ? "sim" : undefined} aria-hidden>{nome?.[0]}</span> }));
vi.mock("pusher-js", () => ({ default: class { subscribe() { return { bind() {} }; } unsubscribe() {} disconnect() {} } }));

import Mensagens from "./Mensagens";
import { EV_CONVERSA_NO_CELULAR } from "@/lib/mensagens/abrirConversa";

const EU = "a".repeat(24), GI = "b".repeat(24), ANA = "c".repeat(24);
const CANAL_GI = "f".repeat(24), CANAL_ANA = "e".repeat(24);
const M1 = "1".repeat(24), M2 = "2".repeat(24), M3 = "3".repeat(24), M4 = "4".repeat(24);
const em = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
const msg = (id: string, autorId: string, texto: string, min: number, o: object = {}) => ({ id, canalId: CANAL_GI, autorTipo: "humano", autorId, texto, mencoes: [], createdAt: em(min), autorNome: autorId === EU ? "Eu" : "Giulia", autorAvatar: null, ...o });

const st: any = {};
const resp = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });
const lista = () => ({
  agentes: [],
  conversas: [
    { id: CANAL_GI, tipo: "pessoa", chave: GI, titulo: "Giulia", avatar: null, ultima: { texto: "oi", em: em(1), autorNome: "Giulia" }, naoLidas: 0, vistoEm: em(0) },
    { id: CANAL_ANA, tipo: "pessoa", chave: ANA, titulo: "Ana", avatar: null, ultima: { texto: "tchau", em: em(30), autorNome: "Ana" }, naoLidas: 0, vistoEm: em(0) },
  ],
  arquivadas: [],
});

beforeEach(() => {
  sessionStorage.clear(); localStorage.clear();
  Object.assign(st, {
    chamadas: [],
    msgs: [
      msg(M1, GI, "qual é a prova de amanhã?", 4),
      msg(M2, GI, "acho que é de biologia", 3),
      msg(M3, EU, "acho que bio", 2),
      msg(M4, EU, "😂", 1),
    ],
  });
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url), metodo = init?.method ?? "GET";
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    if (metodo !== "GET") st.chamadas.push([metodo, u, body]);
    if (u.startsWith("/api/mensagens/previa-link?url=")) return resp(200, { previa: { url: "https://exemplo.com.br/artigo", site: "Exemplo", titulo: "Como estudar biologia", descricao: "Um guia curto", imagem: null } });
    if (u.startsWith("/api/mensagens")) return resp(200, lista());
    if (u.includes("/lida")) return resp(200, metodo === "POST" ? { ok: true } : { leituras: [] });
    const reacao = u.match(/\/mensagem\/([a-f0-9]{24})\/reacao$/);
    if (reacao) return resp(200, { mensagem: { ...st.msgs.find((m: any) => m.id === reacao[1]), reacoes: [{ emoji: body.emoji, quem: [EU] }] } });
    if (/\/mensagem$/.test(u) && metodo === "POST") return resp(200, { mensagem: msg("9".repeat(24), EU, body.texto, 0) });
    if (/^\/api\/canal\/[a-f0-9]{24}/.test(u)) return resp(200, { eu: { id: EU, nome: "Eu", avatar: null }, mensagens: u.includes("desde=") ? [] : st.msgs });
    return resp(404, {});
  }));
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers(); });

const abrirGiulia = async () => {
  render(<Mensagens />);
  await screen.findAllByText("Giulia");
  const b = screen.getAllByText("Giulia").map((e) => e.closest("button")).find((x) => x?.closest("[data-lista-conversas]"))!;
  fireEvent.click(b);
  await screen.findByText("acho que bio");
};
const linha = (texto: string) => screen.getAllByText(texto).map((e) => e.closest("[data-msg-id]") as HTMLElement).find(Boolean)!;
const bolha = (texto: string) => linha(texto).querySelector("[data-balao] .rounded-2xl") as HTMLElement;
const abrirMenu = (texto: string) => {
  fireEvent.click(within(linha(texto)).getByRole("button", { name: "Ações da mensagem" }));
  return screen.getByRole("menu", { name: "Ações da mensagem" });
};
const campo = () => screen.getByRole("textbox", { name: "Mensagem" }) as HTMLTextAreaElement;
const esperar = (ms: number) => act(() => new Promise((r) => setTimeout(r, ms)));
const tocar = (el: HTMLElement, x = 20, y = 20) => fireEvent.touchStart(el, { touches: [{ clientX: x, clientY: y }] });
const mover = (el: HTMLElement, x: number, y = 20) => fireEvent.touchMove(el, { touches: [{ clientX: x, clientY: y }] });

describe("#988 · ideia 1 (PR 2, item 10): a linha da mensagem escolhida ganha a faixa", () => {
  it("com o menu aberto, a linha escolhida tem a faixa ciano; as outras NÃO apagam (nada de figurinha fantasma); fechou, sai", async () => {
    await abrirGiulia();
    abrirMenu("acho que bio");
    expect(linha("acho que bio").dataset.escolhida).toBe("sim");
    expect(linha("acho que bio").className).toContain("bg-cyan-500/10");
    expect(linha("acho que bio").className).toContain("-mx-3");
    for (const t of ["qual é a prova de amanhã?", "😂"]) {
      expect(linha(t).dataset.escolhida).toBeUndefined();
      expect(linha(t).className).not.toContain("opacity-30");
      expect(linha(t).className).not.toContain("bg-cyan-500/10");
    }
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(linha("acho que bio").dataset.escolhida).toBeUndefined());
  });
});

describe("#988 · ideias 2, 3 e 4: gestos no celular", () => {
  it("2: segurar vibra (Android) e abre o menu", async () => {
    const vibrate = vi.fn(() => true);
    Object.defineProperty(navigator, "vibrate", { value: vibrate, configurable: true });
    await abrirGiulia();
    tocar(bolha("acho que bio"));
    await esperar(SEGURAR_MS + 60);
    expect(vibrate).toHaveBeenCalledWith(12);
    expect(screen.getByRole("menu", { name: "Ações da mensagem" })).toBeTruthy();
    delete (navigator as any).vibrate;
  });

  it("2: sem vibração no aparelho (iPhone), segurar abre o menu do mesmo jeito", async () => {
    await abrirGiulia();
    tocar(bolha("acho que bio"));
    await esperar(SEGURAR_MS + 60);
    expect(screen.getByRole("menu", { name: "Ações da mensagem" })).toBeTruthy();
  });

  it("3: arrastar para a direita além do limite responde; a bolha volta para o lugar", async () => {
    await abrirGiulia();
    const b = bolha("qual é a prova de amanhã?");
    tocar(b, 20);
    mover(b, 40);
    mover(b, 20 + ARRASTAR_RESPONDE_PX + 10);
    expect(linha("qual é a prova de amanhã?").querySelector("[data-arrastando]")).toBeTruthy();
    fireEvent.touchEnd(b);
    expect(screen.getByText("Respondendo a Giulia")).toBeTruthy();
    expect(linha("qual é a prova de amanhã?").querySelector("[data-arrastando]")).toBeNull();
    expect((linha("qual é a prova de amanhã?").querySelector("[data-balao]") as HTMLElement).style.transform).toBe("");
  });

  it("3: arrasto curto não responde; arrastar para baixo (rolar) não mexe na bolha; e não abre o menu", async () => {
    await abrirGiulia();
    const b = bolha("qual é a prova de amanhã?");
    tocar(b, 20); mover(b, 40); mover(b, 50); fireEvent.touchEnd(b);
    expect(screen.queryByText("Respondendo a Giulia")).toBeNull();
    tocar(b, 20, 20); mover(b, 24, 80); mover(b, 30, 140); fireEvent.touchEnd(b);
    expect(screen.queryByText("Respondendo a Giulia")).toBeNull();
    await esperar(SEGURAR_MS + 60);
    expect(screen.queryByRole("menu", { name: "Ações da mensagem" })).toBeNull();
  });

  it("4: dois toques rápidos mandam ❤️; um toque só não manda nada", async () => {
    await abrirGiulia();
    const b = bolha("acho que bio");
    tocar(b); fireEvent.touchEnd(b);
    await esperar(TOQUE_DUPLO_MS + 50);
    expect(st.chamadas.filter((c: any[]) => c[1].endsWith("/reacao"))).toHaveLength(0);
    tocar(b); fireEvent.touchEnd(b);
    tocar(b); fireEvent.touchEnd(b);
    await waitFor(() => expect(st.chamadas.filter((c: any[]) => c[1].endsWith("/reacao"))).toHaveLength(1));
    expect(st.chamadas.find((c: any[]) => c[1].endsWith("/reacao"))[2]).toEqual({ emoji: "❤️", ligar: true });
  });
});

describe("#988 · ideia 5: sem conexão", () => {
  it("a internet caiu → aviso no alto; voltou → some", async () => {
    await abrirGiulia();
    expect(document.querySelector("[data-sem-conexao]")).toBeNull();
    act(() => { window.dispatchEvent(new Event("offline")); });
    expect(screen.getByText(/Sem conexão\. Tentando de novo/)).toBeTruthy();
    act(() => { window.dispatchEvent(new Event("online")); });
    expect(document.querySelector("[data-sem-conexao]")).toBeNull();
  });
});

describe("#988 · ideia 6: seta ↑ no campo vazio edita a minha última", () => {
  it("campo vazio + ↑ abre a edição da minha última com texto (pula o emoji? não: emoji é texto e dá para editar)", async () => {
    await abrirGiulia();
    fireEvent.keyDown(campo(), { key: "ArrowUp" });
    expect(screen.getByText("Editando mensagem")).toBeTruthy();
    expect(campo().value).toBe("😂");
  });

  it("com texto no campo, ↑ só anda no texto (não edita)", async () => {
    await abrirGiulia();
    fireEvent.change(campo(), { target: { value: "oi" } });
    fireEvent.keyDown(campo(), { key: "ArrowUp" });
    expect(screen.queryByText("Editando mensagem")).toBeNull();
  });
});

describe("#988 · ideia 7: mensagens seguidas viram um bloco", () => {
  it("as duas da Giulia: a 1ª guarda o rabinho, a 2ª cola em cima; as minhas também", async () => {
    await abrirGiulia();
    expect(bolha("qual é a prova de amanhã?").className).toContain("rounded-bl-md");
    expect(bolha("acho que é de biologia").className).toContain("rounded-tl-md");
    expect(bolha("acho que bio").className).toContain("rounded-br-md");
  });
});

describe("#988 · ideia 8: prévia do link", () => {
  it("mensagem com link mostra o cartão (site, título, descrição) que abre em outra aba", async () => {
    st.msgs.push(msg("5".repeat(24), GI, "olha isso https://exemplo.com.br/artigo", 0));
    await abrirGiulia();
    const cartao = (await screen.findByText("Como estudar biologia")).closest("a") as HTMLAnchorElement;
    expect(cartao.getAttribute("href")).toBe("https://exemplo.com.br/artigo");
    expect(cartao.target).toBe("_blank");
    expect(cartao.rel).toContain("noopener");
    expect(screen.getByText("Exemplo")).toBeTruthy();
  });
});

describe("#988 · ideia 9: encaminhar", () => {
  it("Encaminhar → escolhe a Ana → manda o mesmo texto para a conversa dela e avisa", async () => {
    await abrirGiulia();
    fireEvent.click(within(abrirMenu("qual é a prova de amanhã?")).getByRole("menuitem", { name: /Encaminhar/ }));
    const janela = await screen.findByRole("dialog", { name: "Encaminhar para…" });
    expect(janela.closest("[data-encaminhar-fundo]")!.parentElement).toBe(document.body);
    // a conversa de agora não aparece na lista
    expect(within(janela).queryByText("Giulia")).toBeNull();
    // #991: tocar marca com ✓; o envio é no "Enviar (1)"
    fireEvent.click(await within(janela).findByText("Ana"));
    fireEvent.click(within(janela).getByRole("button", { name: "Enviar (1)" }));
    await waitFor(() => expect(st.chamadas.some((c: any[]) => c[1] === `/api/canal/${CANAL_ANA}/mensagem` && c[2].texto === "qual é a prova de amanhã?")).toBe(true));
    expect(await screen.findByText("Encaminhada para Ana")).toBeTruthy();
    expect(screen.queryByRole("dialog", { name: "Encaminhar para…" })).toBeNull();
  });

  it("a busca da janela diz quando não acha; Esc fecha", async () => {
    await abrirGiulia();
    fireEvent.click(within(abrirMenu("acho que bio")).getByRole("menuitem", { name: /Encaminhar/ }));
    const janela = await screen.findByRole("dialog", { name: "Encaminhar para…" });
    await within(janela).findByText("Ana");
    fireEvent.change(within(janela).getByRole("textbox", { name: "Buscar conversa para encaminhar" }), { target: { value: "zzz" } });
    expect(within(janela).getByText("Nenhuma conversa encontrada para “zzz”")).toBeTruthy();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Encaminhar para…" })).toBeNull();
  });
});

describe("#988 · acabamentos", () => {
  it("só emoji (até 3) aparece grande e sem balão", async () => {
    await abrirGiulia();
    const solto = linha("😂").querySelector("[data-so-emoji]") as HTMLElement;
    expect(solto).toBeTruthy();
    expect(solto.className).toContain("text-[56px]");
    expect(linha("😂").querySelector("[data-solta]")).toBeTruthy();
  });

  it("busca na conversa: setas pulam entre os achados ('2 de 2' → '1 de 2'), sem esconder as outras", async () => {
    await abrirGiulia();
    fireEvent.click(screen.getByRole("button", { name: "Buscar na conversa" }));
    const busca = screen.getByRole("textbox", { name: "Buscar nesta conversa" });
    fireEvent.change(busca, { target: { value: "acho" } });
    expect(screen.getByRole("status").textContent).toBe("2 de 2");
    expect(screen.getByText("qual é a prova de amanhã?")).toBeTruthy();
    expect(bolha("acho que bio").className).toContain("ring-cyan-400");
    fireEvent.click(screen.getByRole("button", { name: "Achado anterior" }));
    expect(screen.getByRole("status").textContent).toBe("1 de 2");
    expect(bolha("acho que é de biologia").className).toContain("ring-cyan-400");
    fireEvent.keyDown(busca, { key: "Enter", shiftKey: true });
    expect(screen.getByRole("status").textContent).toBe("2 de 2");
    fireEvent.click(screen.getByRole("button", { name: "Próximo achado" }));
    expect(screen.getByRole("status").textContent).toBe("1 de 2");
    fireEvent.change(busca, { target: { value: "xyz" } });
    expect(screen.getByRole("status").textContent).toBe("Nada encontrado");
  });

  it("o campo cresce com o texto até o máximo e depois rola", async () => {
    await abrirGiulia();
    let alto = 70;
    vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockImplementation(function (this: HTMLElement) { return this.tagName === "TEXTAREA" ? alto : 0; });
    fireEvent.change(campo(), { target: { value: "uma\nduas" } });
    expect(campo().style.height).toBe("70px");
    expect(campo().style.overflowY).toBe("hidden");
    alto = 400;
    fireEvent.change(campo(), { target: { value: "uma\nduas\ntres\nquatro\ncinco\nseis\nsete\noito" } });
    expect(campo().style.height).toBe(`${CAMPO_MAX_PX}px`);
    expect(campo().style.overflowY).toBe("auto");
  });

  it("Enviar desligado tem contraste no tema claro; campo e busca têm id e name", async () => {
    await abrirGiulia();
    const enviar = screen.getByRole("button", { name: "Enviar" });
    expect(enviar.className).toContain("disabled:bg-slate-300");
    expect(enviar.className).toContain("disabled:text-slate-600");
    expect(campo().name).toBe("mensagem");
    expect(campo().id).toBe("mensagens-campo");
    const buscaLista = screen.getByRole("textbox", { name: "Buscar conversa" }) as HTMLInputElement;
    expect(buscaLista.name).toBe("buscar-conversa");
  });

  it("um <main> só: a área da conversa é uma região", async () => {
    await abrirGiulia();
    expect(document.querySelectorAll("main")).toHaveLength(0);
    expect(screen.getByRole("region", { name: "Conversa" })).toBeTruthy();
  });

  it("busca da lista sem resultado: diz o que não achou; o X e o Esc limpam", async () => {
    render(<Mensagens />);
    await screen.findAllByText("Giulia");
    const busca = screen.getByRole("textbox", { name: "Buscar conversa" }) as HTMLInputElement;
    fireEvent.change(busca, { target: { value: "zzz" } });
    expect(screen.getByText("Nenhuma conversa encontrada para “zzz”")).toBeTruthy();
    // dois jeitos de limpar: o X dentro do campo e o botão no aviso
    expect(screen.getAllByRole("button", { name: "Limpar a busca" })).toHaveLength(2);
    fireEvent.click(screen.getAllByRole("button", { name: "Limpar a busca" })[0]!);
    expect(busca.value).toBe("");
    fireEvent.change(busca, { target: { value: "zzz" } });
    fireEvent.keyDown(busca, { key: "Escape" });
    expect(busca.value).toBe("");
    expect(screen.queryByText(/Nenhuma conversa encontrada/)).toBeNull();
  });

  it("o fundo da 'Nova conversa' cobre a tela toda (fica no body, fixo)", async () => {
    render(<Mensagens />);
    await screen.findAllByText("Giulia");
    fireEvent.click(document.querySelector("[data-nova-conversa]") as HTMLElement);
    const fundo = document.querySelector("[data-nova-conversa-fundo]") as HTMLElement;
    expect(fundo.parentElement).toBe(document.body);
    expect(fundo.className).toContain("fixed inset-0");
  });
});

describe("#988 · funções da busca", () => {
  it("textoAchado e o mapa sem acento", () => {
    expect(textoAchado(1, 5)).toBe("2 de 5");
    expect(textoAchado(0, 0)).toBe("Nada encontrado");
    const { base, mapa } = semAcentoComMapa("Fotossíntese É");
    expect(base).toBe("fotossintese e");
    expect(mapa[base.indexOf("intese")]).toBe("Fotossíntese É".indexOf("íntese"));
  });
});

describe("#988 PR 2 · itens 11 a 14", () => {
  it("11: o aviso 'Sem conexão' tem fundo sólido nos dois temas", async () => {
    await abrirGiulia();
    act(() => { window.dispatchEvent(new Event("offline")); });
    const aviso = document.querySelector("[data-sem-conexao]") as HTMLElement;
    expect(aviso.className).toContain("bg-amber-100");
    expect(aviso.className).toContain("dark:bg-amber-950");
    expect(aviso.className).not.toMatch(/dark:bg-amber-\d+\//);
    act(() => { window.dispatchEvent(new Event("online")); });
  });

  it("12: o Esc fecha a busca também com o foco nas setas (não só no campo)", async () => {
    await abrirGiulia();
    fireEvent.click(screen.getByRole("button", { name: "Buscar na conversa" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Buscar nesta conversa" }), { target: { value: "acho" } });
    const seta = screen.getByRole("button", { name: "Achado anterior" });
    fireEvent.click(seta);
    seta.focus();
    fireEvent.keyDown(seta, { key: "Escape" });
    expect(screen.queryByRole("textbox", { name: "Buscar nesta conversa" })).toBeNull();
  });

  it("12: o Esc no campo continua fechando", async () => {
    await abrirGiulia();
    fireEvent.click(screen.getByRole("button", { name: "Buscar na conversa" }));
    fireEvent.keyDown(screen.getByRole("textbox", { name: "Buscar nesta conversa" }), { key: "Escape" });
    expect(screen.queryByRole("textbox", { name: "Buscar nesta conversa" })).toBeNull();
  });

  it("13: tela baixa (celular deitado) → o campo cresce menos; ao girar, refaz", async () => {
    expect(alturaMaxCampo(900)).toBe(CAMPO_MAX_PX);
    expect(alturaMaxCampo(390)).toBe(117);
    expect(alturaMaxCampo(200)).toBe(72);
    expect(alturaMaxCampo(0)).toBe(CAMPO_MAX_PX);
    await abrirGiulia();
    vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockImplementation(function (this: HTMLElement) { return this.tagName === "TEXTAREA" ? 400 : 0; });
    const antes = window.innerHeight;
    try {
      Object.defineProperty(window, "innerHeight", { value: 390, configurable: true });
      fireEvent.change(campo(), { target: { value: "texto longo\n".repeat(8) } });
      expect(campo().style.height).toBe("117px");
      expect(campo().style.overflowY).toBe("auto");
      Object.defineProperty(window, "innerHeight", { value: 900, configurable: true });
      act(() => { window.dispatchEvent(new Event("resize")); });
      expect(campo().style.height).toBe(`${CAMPO_MAX_PX}px`);
    } finally {
      Object.defineProperty(window, "innerHeight", { value: antes, configurable: true });
    }
  });

  it("14: a área das mensagens corta o que sairia dela (o ↓ não sobe por cima do topo)", async () => {
    await abrirGiulia();
    const area = (document.querySelector("[data-conversa-rolagem]") as HTMLElement).parentElement as HTMLElement;
    expect(area.className).toContain("relative");
    expect(area.className).toContain("overflow-hidden");
  });
});

describe("#988 PR 2 · item 15: a barra de baixo some também com o celular deitado", () => {
  it("com a tela em duas colunas (deitado), abrir uma conversa avisa a página; fechar a tela das Mensagens avisa que saiu", async () => {
    const avisos: boolean[] = [];
    const ouvir = (e: Event) => avisos.push((e as CustomEvent<boolean>).detail);
    window.addEventListener(EV_CONVERSA_NO_CELULAR, ouvir);
    try {
      const { unmount } = render(<Mensagens />);
      await screen.findAllByText("Giulia");
      expect(avisos.at(-1)).toBe(false);
      const b = screen.getAllByText("Giulia").map((e) => e.closest("button")).find((x) => x?.closest("[data-lista-conversas]"))!;
      fireEvent.click(b);
      await screen.findByText("acho que bio");
      expect(avisos.at(-1)).toBe(true);
      unmount();
      expect(avisos.at(-1)).toBe(false);
    } finally { window.removeEventListener(EV_CONVERSA_NO_CELULAR, ouvir); }
  });
});
