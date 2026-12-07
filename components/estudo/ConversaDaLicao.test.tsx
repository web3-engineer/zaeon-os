// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor, act, within } from "@testing-library/react";
import type { NoEstudo } from "@/lib/estudo/tipos";

const m = vi.hoisted(() => ({
  enviar: vi.fn(async (_t: string) => {}),
  opcoes: [] as any[],
  mensagens: [] as any[],
  gerarArtefato: vi.fn(),
  gravarArtefato: vi.fn(),
  gravarTurno: vi.fn(),
}));
vi.mock("@/lib/chat/useAuraChat", async (orig) => ({
  ...(await orig<any>()),
  useAuraChat: (o: any) => { m.opcoes.push(o); return { mensagens: m.mensagens, enviar: m.enviar, enviando: false, limpar: () => {} }; },
}));
vi.mock("@/lib/studio/studioClient", () => ({ gerarArtefato: m.gerarArtefato }));
vi.mock("@/lib/chat/conversasServidor", () => ({ gravarArtefato: m.gravarArtefato, gravarTurno: m.gravarTurno }));
vi.mock("@/components/study/StructuredAnswerView", () => ({ default: ({ answer }: any) => <div data-testid="resposta">{answer.nucleo}</div> }));
vi.mock("@/components/study/ChatMarkdown", () => ({ default: ({ text }: { text: string }) => <div>{text}</div> }));

import ConversaDaLicao from "./ConversaDaLicao";

const ARVORE: NoEstudo[] = [{ id: "m1", tipo: "modulo", titulo: "Sistema esquelético", filhos: [
  { id: "l1", tipo: "licao", titulo: "Crânio", filhos: [] },
  { id: "l2", tipo: "licao", titulo: "Coluna", filhos: [] },
] }];
const ok = (b: unknown, status = 200) => ({ ok: status < 400, status, json: async () => b }) as Response;

function servidor(conversas: unknown[] = []) {
  const chamadas: { url: string; metodo: string; corpo?: any }[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (u: any, init?: any) => {
    const metodo = init?.method ?? "GET";
    chamadas.push({ url: String(u), metodo, corpo: init?.body ? JSON.parse(init.body) : undefined });
    if (metodo === "GET") return ok({ conversas });
    return ok({ ok: true });
  });
  return chamadas;
}
beforeEach(() => { m.enviar.mockClear(); m.opcoes = []; m.mensagens = []; m.gerarArtefato.mockReset(); m.gravarArtefato.mockReset(); m.gravarTurno.mockReset(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("ConversaDaLicao", () => {
  it("lista só as MINHAS conversas desta lição e mostra onde salva", async () => {
    const chamadas = servidor([{ id: "t1", titulo: "suturas", criadaEm: 1, tocadaEm: 2 }]);
    render(<ConversaDaLicao estudoId="e1" noId="l1" papel="editor" arvore={ARVORE} />);
    expect(await screen.findByText("suturas")).toBeTruthy();
    expect(chamadas[0].url).toBe("/api/ai/conversas?surface=estudos&estudoId=e1&noId=l1");
    expect(screen.getByText("Salvando em").textContent).toContain("Salvando em");
    expect(screen.getByText("Sistema esquelético › Crânio")).toBeTruthy();
    // o chat é o de sempre, na conversa aberta
    await waitFor(() => expect(m.opcoes.at(-1)).toMatchObject({ scopeId: "t1", surface: "estudos" }));
  });

  it("Nova conversa nesta lição: liga a conversa nova à lição ANTES da 1ª mensagem", async () => {
    const chamadas = servidor([]);
    render(<ConversaDaLicao estudoId="e1" noId="l1" papel="editor" arvore={ARVORE} />);
    fireEvent.click(await screen.findByRole("button", { name: "Nova conversa nesta lição" }));
    await waitFor(() => expect(chamadas.some((c) => c.metodo === "PUT")).toBe(true));
    const put = chamadas.find((c) => c.metodo === "PUT")!;
    expect(put.url).toBe("/api/estudo/e1");
    expect(put.corpo).toEqual({ conversa: { scopeId: expect.stringMatching(/^t[a-z0-9]+$/), noId: "l1" } });
    await waitFor(() => expect(m.opcoes.at(-1)?.scopeId).toBe(put.corpo.conversa.scopeId));
    expect(m.enviar).not.toHaveBeenCalled();
  });

  it("sem conversa ainda: o primeiro envio cria e liga a conversa, depois manda a mensagem", async () => {
    const chamadas = servidor([]);
    render(<ConversaDaLicao estudoId="e1" noId="l2" papel="dono" arvore={ARVORE} />);
    const caixa = await screen.findByRole("textbox", { name: "Mensagem" });
    fireEvent.change(caixa, { target: { value: "faz um diagrama das vértebras" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(m.enviar).toHaveBeenCalledWith("faz um diagrama das vértebras"));
    const put = chamadas.find((c) => c.metodo === "PUT")!;
    expect(put.corpo.conversa.noId).toBe("l2");
    expect(m.opcoes.at(-1)?.scopeId).toBe(put.corpo.conversa.scopeId);
  });

  it("lição que não existe mais: pede pra escolher onde salvar e trava o envio até escolher", async () => {
    const chamadas = servidor([{ id: "t1", titulo: "velha", criadaEm: 1, tocadaEm: 2 }]);
    const escolher = vi.fn();
    render(<ConversaDaLicao estudoId="e1" noId="sumiu" papel="editor" arvore={ARVORE} onEscolherLicao={escolher} />);
    expect(await screen.findByText("Escolha onde salvar")).toBeTruthy();
    const caixa = screen.getByRole("textbox", { name: "Mensagem" }) as HTMLTextAreaElement;
    fireEvent.change(caixa, { target: { value: "oi" } });
    expect((screen.getByRole("button", { name: "Enviar" }) as HTMLButtonElement).disabled).toBe(true);
    expect(caixa.disabled).toBe(true);
    await waitFor(() => expect(m.opcoes.at(-1)?.scopeId).toBe("t1"));
    fireEvent.change(screen.getByRole("combobox", { name: "Escolha onde salvar" }), { target: { value: "l2" } });
    // a conversa aberta passa a salvar na lição escolhida
    await waitFor(() => expect(chamadas.find((c) => c.metodo === "PUT")?.corpo).toEqual({ conversa: { scopeId: "t1", noId: "l2" } }));
    expect(escolher).toHaveBeenCalledWith("l2");
  });

  it("trocar de lição troca as conversas: a da lição de antes sai da tela", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (u: any) =>
      ok({ conversas: String(u).includes("noId=l1") ? [{ id: "t1", titulo: "da l1", criadaEm: 1, tocadaEm: 2 }] : [] }));
    const { rerender } = render(<ConversaDaLicao estudoId="e1" noId="l1" papel="editor" arvore={ARVORE} />);
    expect(await screen.findByText("da l1")).toBeTruthy();
    await waitFor(() => expect(m.opcoes.at(-1)?.scopeId).toBe("t1"));
    const antes = m.opcoes.length;
    rerender(<ConversaDaLicao estudoId="e1" noId="l2" papel="editor" arvore={ARVORE} />);
    await waitFor(() => expect(screen.queryByText("da l1")).toBeNull());
    expect(screen.getByText("Sistema esquelético › Coluna")).toBeTruthy();
    // o chat da conversa da l1 não renderiza mais (nenhuma chamada nova ao hook com t1)
    expect(m.opcoes.slice(antes + 1).some((o) => o.scopeId === "t1")).toBe(false);
  });

  it("leitor não conversa: sem caixa de mensagem nem nova conversa", async () => {
    servidor([]);
    render(<ConversaDaLicao estudoId="e1" noId="l1" papel="leitor" arvore={ARVORE} />);
    await screen.findByText(/só leitura/i);
    expect(screen.queryByRole("textbox", { name: "Mensagem" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Nova conversa nesta lição" })).toBeNull();
  });

  it("resposta estruturada pelo StructuredAnswerView; turno pronto vai pro servidor", async () => {
    servidor([{ id: "t1", titulo: "suturas", criadaEm: 1, tocadaEm: 2 }]);
    const aoSalvar = vi.fn();
    const { rerender } = render(<ConversaDaLicao estudoId="e1" noId="l1" papel="editor" arvore={ARVORE} aoSalvar={aoSalvar} />);
    await waitFor(() => expect(m.opcoes.at(-1)?.scopeId).toBe("t1"));
    m.mensagens = [{ id: "u", role: "user", text: "o que é sutura?", at: 1 }, { id: "r", role: "assistant", text: "", chegando: true, at: 2 }];
    rerender(<ConversaDaLicao estudoId="e1" noId="l1" papel="editor" arvore={ARVORE} aoSalvar={aoSalvar} />);
    m.mensagens = [m.mensagens[0], { id: "r", role: "assistant", text: "Articulação fibrosa", answer: { nucleo: "Articulação fibrosa" }, at: 2 }];
    rerender(<ConversaDaLicao estudoId="e1" noId="l1" papel="editor" arvore={ARVORE} aoSalvar={aoSalvar} />);
    expect(screen.getByTestId("resposta").textContent).toBe("Articulação fibrosa");
    await waitFor(() => expect(m.gravarTurno).toHaveBeenCalledTimes(1));
    expect(m.gravarTurno.mock.calls[0]).toEqual(["estudos", expect.objectContaining({ id: "t1" }), "o que é sutura?", "Articulação fibrosa"]);
    expect(aoSalvar).toHaveBeenCalled();
  });

  it("ação do Studio: gera o artefato e grava na conversa (o servidor anexa na lição)", async () => {
    servidor([{ id: "t1", titulo: "suturas", criadaEm: 1, tocadaEm: 2 }]);
    m.gerarArtefato.mockResolvedValue({ tipo: "pronto", bloco: { studioKind: "diagram", artifactId: "art1", title: "Suturas" } });
    render(<ConversaDaLicao estudoId="e1" noId="l1" papel="editor" arvore={ARVORE} />);
    await waitFor(() => expect(m.opcoes.at(-1)?.scopeId).toBe("t1"));
    await act(async () => { m.opcoes.at(-1).onAcao({ kind: "diagram", topic: "suturas do crânio", msgId: "r" }); });
    await waitFor(() => expect(m.gravarArtefato).toHaveBeenCalled());
    expect(m.gerarArtefato).toHaveBeenCalledWith("diagram", expect.objectContaining({ topic: "suturas do crânio", sala: "estudos" }));
    expect(m.gravarArtefato).toHaveBeenCalledWith("estudos", expect.objectContaining({ id: "t1" }), { studioKind: "diagram", artifactId: "art1", title: "Suturas" });
  });

  it("ação do Studio sem número (guia, flashcards…): mostra o conteúdo na conversa e avisa que não fica na lição", async () => {
    servidor([{ id: "t1", titulo: "suturas", criadaEm: 1, tocadaEm: 2 }]);
    m.gerarArtefato.mockResolvedValue({ tipo: "pronto", bloco: { studioKind: "flashcards", title: "Cartões do crânio", data: { cards: [{ front: "Quantos ossos?", back: "22" }] } } });
    render(<ConversaDaLicao estudoId="e1" noId="l1" papel="editor" arvore={ARVORE} />);
    await waitFor(() => expect(m.opcoes.at(-1)?.scopeId).toBe("t1"));
    await act(async () => { m.opcoes.at(-1).onAcao({ kind: "flashcards", topic: "crânio", msgId: "r" }); });
    expect(await screen.findByText("Isso ainda não fica guardado na lição.")).toBeTruthy();
    expect(screen.getByText(/Cartões do crânio/)).toBeTruthy();
    expect(screen.getByText(/Quantos ossos\?/)).toBeTruthy();
    expect(m.gravarArtefato).not.toHaveBeenCalled();
    expect(screen.queryByText(/Gerando/)).toBeNull();
  });

  it("imagem sem número: aparece na conversa pela dataUrl, com o mesmo aviso", async () => {
    servidor([{ id: "t1", titulo: "suturas", criadaEm: 1, tocadaEm: 2 }]);
    m.gerarArtefato.mockResolvedValue({ tipo: "pronto", bloco: { studioKind: "image", title: "Crânio lateral", dataUrl: "data:image/png;base64,AAAA" } });
    render(<ConversaDaLicao estudoId="e1" noId="l1" papel="editor" arvore={ARVORE} />);
    await waitFor(() => expect(m.opcoes.at(-1)?.scopeId).toBe("t1"));
    await act(async () => { m.opcoes.at(-1).onAcao({ kind: "image", topic: "crânio", msgId: "r" }); });
    expect((await screen.findByRole("img", { name: "Crânio lateral" })).getAttribute("src")).toBe("data:image/png;base64,AAAA");
    expect(screen.getByText("Isso ainda não fica guardado na lição.")).toBeTruthy();
  });
  it("a conversa começada fora da sala hidrata do servidor (surface estudos, o scopeId dela)", async () => {
    servidor([{ id: "t1", titulo: "criou o estudo", criadaEm: 1, tocadaEm: 2 }]);
    render(<ConversaDaLicao estudoId="e1" noId="l1" papel="editor" arvore={ARVORE} />);
    await waitFor(() => expect(m.opcoes.at(-1)?.scopeId).toBe("t1"));
    const hidratar = m.opcoes.at(-1)!.hidratar as () => Promise<any[]>;
    expect(typeof hidratar).toBe("function");
    vi.spyOn(globalThis, "fetch").mockImplementation(async (u: any) => ok(String(u).startsWith("/api/ai/transcript?")
      ? { messages: [{ id: "w1", role: "user", text: "cria um estudo de crânio", at: "2026-11-29T12:00:00.000Z" }, { id: "w2", role: "assistant", text: "Criei.", at: "2026-11-29T12:00:01.000Z" }] }
      : {}));
    const msgs = await hidratar();
    expect(msgs.map((x) => [x.role, x.text])).toEqual([["user", "cria um estudo de crânio"], ["assistant", "Criei."]]);
    const url = String((globalThis.fetch as any).mock.calls.at(-1)[0]);
    expect(url).toMatch(/^\/api\/ai\/transcript\?/);
    expect(new URLSearchParams(url.split("?")[1]).get("surface")).toBe("estudos");
    expect(new URLSearchParams(url.split("?")[1]).get("scopeId")).toBe("t1");
  });

  describe("Sem lugar: as minhas conversas cuja lição foi apagada (ou que nunca tiveram lição)", () => {
    function comOrfas() {
      const chamadas: { url: string; metodo: string; corpo?: any }[] = [];
      vi.spyOn(globalThis, "fetch").mockImplementation(async (u: any, init?: any) => {
        const url = String(u), metodo = init?.method ?? "GET";
        chamadas.push({ url, metodo, corpo: init?.body ? JSON.parse(init.body) : undefined });
        if (metodo !== "GET") return ok({ ok: true });
        if (url.includes("noId=")) return ok({ conversas: [{ id: "t1", titulo: "da l1", criadaEm: 1, tocadaEm: 2 }] });
        return ok({ conversas: [
          { id: "t1", titulo: "da l1", noId: "l1", criadaEm: 1, tocadaEm: 2 },
          { id: "t9", titulo: "da apagada", noId: "sumiu", criadaEm: 1, tocadaEm: 3 },
          { id: "t8", titulo: "sem lição", criadaEm: 1, tocadaEm: 4 },
        ] });
      });
      return chamadas;
    }
    it("aparecem num grupo Sem lugar, cada uma com Escolha onde salvar", async () => {
      const chamadas = comOrfas();
      render(<ConversaDaLicao estudoId="e1" noId="l1" papel="editor" arvore={ARVORE} />);
      const grupo = await screen.findByRole("group", { name: "Sem lugar" });
      expect(within(grupo).getByRole("button", { name: /da apagada/ }).textContent).toContain("Escolha onde salvar");
      expect(within(grupo).getByRole("button", { name: /sem lição/ }).textContent).toContain("Escolha onde salvar");
      expect(within(grupo).queryByRole("button", { name: /da l1/ })).toBeNull();
      expect(chamadas.some((c) => c.url === "/api/ai/conversas?surface=estudos&estudoId=e1")).toBe(true);
    });
    it("abrir uma delas trava o envio até escolher a lição; escolher religa a conversa (PUT) e ela sai do grupo", async () => {
      const chamadas = comOrfas();
      const escolher = vi.fn();
      render(<ConversaDaLicao estudoId="e1" noId="l1" papel="editor" arvore={ARVORE} onEscolherLicao={escolher} />);
      fireEvent.click(await screen.findByRole("button", { name: /da apagada/ }));
      await waitFor(() => expect(m.opcoes.at(-1)?.scopeId).toBe("t9"));
      expect((screen.getByRole("textbox", { name: "Mensagem" }) as HTMLTextAreaElement).disabled).toBe(true);
      fireEvent.change(screen.getByRole("combobox", { name: "Escolha onde salvar" }), { target: { value: "l2" } });
      await waitFor(() => expect(chamadas.find((c) => c.metodo === "PUT")?.corpo).toEqual({ conversa: { scopeId: "t9", noId: "l2" } }));
      expect(escolher).toHaveBeenCalledWith("l2");
      await waitFor(() => expect(within(screen.getByRole("group", { name: "Sem lugar" })).queryByRole("button", { name: /da apagada/ })).toBeNull());
    });
    it("religar à lição que já está na tela: ao trocar de lição depois, a conversa sai da tela (não segue salvando na antiga)", async () => {
      comOrfas();
      const { rerender } = render(<ConversaDaLicao estudoId="e1" noId="l1" papel="editor" arvore={ARVORE} onEscolherLicao={() => {}} />);
      fireEvent.click(await screen.findByRole("button", { name: /da apagada/ }));
      await waitFor(() => expect(m.opcoes.at(-1)?.scopeId).toBe("t9"));
      fireEvent.change(screen.getByRole("combobox", { name: "Escolha onde salvar" }), { target: { value: "l1" } });
      // religada à lição atual: continua aberta e destrava
      await waitFor(() => expect((screen.getByRole("textbox", { name: "Mensagem" }) as HTMLTextAreaElement).disabled).toBe(false));
      expect(m.opcoes.at(-1)?.scopeId).toBe("t9");
      const antes = m.opcoes.length;
      rerender(<ConversaDaLicao estudoId="e1" noId="l2" papel="editor" arvore={ARVORE} onEscolherLicao={() => {}} />);
      await waitFor(() => expect(screen.getByText("Sistema esquelético › Coluna")).toBeTruthy());
      // na l2 abre a conversa da l2 (o mock devolve t1), nunca a t9 que salva na l1
      await waitFor(() => expect(m.opcoes.at(-1)?.scopeId).toBe("t1"));
      // (o 1º render da troca ainda é o de antes do efeito, como no teste "trocar de lição")
      expect(m.opcoes.slice(antes + 1).some((o) => o.scopeId === "t9")).toBe(false);
    });
    it("leitor não vê o grupo (nem lê a lista)", async () => {
      const chamadas = comOrfas();
      render(<ConversaDaLicao estudoId="e1" noId="l1" papel="leitor" arvore={ARVORE} />);
      await screen.findByText(/Você tem só leitura/);
      expect(screen.queryByRole("group", { name: "Sem lugar" })).toBeNull();
      expect(chamadas.some((c) => c.url.startsWith("/api/ai/conversas"))).toBe(false);
    });
  });
});

describe("ConversaDaLicao — #926", () => {
  it("estudo sem lição: explica que precisa criar a 1ª, sem o 'não existe mais' e sem o seletor", async () => {
    servidor();
    render(<ConversaDaLicao estudoId="e1" noId={null} papel="dono" arvore={[]} />);
    expect(await screen.findByText(/Este estudo ainda não tem lição/)).toBeTruthy();
    expect(screen.queryByText(/não existe mais/)).toBeNull();
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.queryByRole("button", { name: /Nova conversa/ })).toBeNull();
  });

  it("sem lição escolhida: pede para escolher onde salvar (não diz que a lição sumiu)", async () => {
    servidor();
    render(<ConversaDaLicao estudoId="e1" noId={null} papel="dono" arvore={ARVORE} />);
    expect(await screen.findByText("Escolha em qual lição salvar. Até você escolher, nada é salvo.")).toBeTruthy();
    expect(screen.queryByText(/não existe mais/)).toBeNull();
  });

  it("o exemplo da caixa fala da lição escolhida", async () => {
    servidor();
    render(<ConversaDaLicao estudoId="e1" noId="l2" papel="dono" arvore={ARVORE} />);
    await waitFor(() => expect((screen.getByRole("textbox", { name: "Mensagem" }) as HTMLTextAreaElement).placeholder).toBe("Ex.: faz um resumo de Coluna"));
  });
});
