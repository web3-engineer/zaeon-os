// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor, within } from "@testing-library/react";
import type { NoEstudo } from "@/lib/estudo/tipos";

const abrirDocumento = vi.hoisted(() => vi.fn());
vi.mock("@/lib/chat/documentos", () => ({ abrirDocumento, ORIGEM_SALA_ESTUDO: "sala-estudo", KINDS_EM_ABA: new Set(["diagram", "aula", "caderno", "forja", "device"]) }));
vi.mock("@/components/study/ChatMarkdown", () => ({ default: ({ text }: { text: string }) => <div data-testid="md">{text}</div> }));
// a conversa tem o seu próprio teste; aqui só importa onde ela salva e se ela aparece
vi.mock("./ConversaDaLicao", () => ({ default: ({ noId, papel }: { noId: string | null; papel: string }) => <div data-testid="conversa" data-no={noId ?? ""} data-papel={papel} /> }));
vi.mock("next/dynamic", () => ({ default: () => () => null }));
const pedirTexto = vi.hoisted(() => vi.fn());
vi.mock("@/lib/ui/avisos", async (orig) => ({ ...(await orig<object>()), pedirTexto }));

import SalaEstudo, { ordemDeLeitura, primeiroArquivoDa, DESFAZER_MS, avisoQuemPerde, destinosDaArvore, listaDeNomes } from "./SalaEstudo";
import { ESTUDO_EXEMPLO } from "@/lib/estudo/exemplo";
import Visor from "./Visor";

afterEach(() => { cleanup(); vi.restoreAllMocks(); abrirDocumento.mockReset(); });
beforeEach(() => { Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" }); });

const ARVORE: NoEstudo[] = [{
  id: "m1", tipo: "modulo", titulo: "Sistema esquelético", filhos: [
    { id: "l1", tipo: "licao", titulo: "Crânio", filhos: [] },
    { id: "l2", tipo: "licao", titulo: "Coluna", filhos: [] },
  ],
}];
const arq = (id: string, o: object = {}) => ({ id, estudoId: "e1", noId: "l1", nome: `${id}.md`, tipo: "texto", conteudo: `conteúdo ${id}`, lang: null, ref: null, origem: "chat", autorId: "eu1", conversaId: null, chave: id, createdAt: "2026-11-29T12:00:00.000Z", ...o });
const ok = (b: unknown, status = 200) => ({ ok: status < 400, status, json: async () => b }) as Response;

function servidor(papel: string, arquivos = [arq("a1"), arq("a2", { autorId: "ana", autorNome: "Ana" })]) {
  const chamadas: { url: string; metodo: string; corpo?: any }[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (u: any, init?: any) => {
    const metodo = init?.method ?? "GET";
    chamadas.push({ url: String(u), metodo, corpo: init?.body ? JSON.parse(init.body) : undefined });
    if (metodo === "GET" && String(u) === "/api/estudo/e1") return ok({ estudo: { id: "e1", titulo: "Anatomia", rev: 3, status: "rascunho", arvore: ARVORE }, arquivos, papel, eu: "eu1" });
    if (metodo === "PUT") return ok({ ok: true, rev: 4 });
    return ok({ ok: true, pessoas: [], membros: [] });
  });
  return chamadas;
}
const abrirSala = async () => {
  render(<SalaEstudo estudoId="e1" />);
  await screen.findByRole("heading", { name: "Anatomia" });
  // a 1ª leitura abre o módulo num efeito logo depois do título: espera a lição aparecer (aberta ou fechada)
  await waitFor(() => expect(screen.queryAllByText("A1").length || screen.queryByRole("button", { name: "Abrir Crânio" })).toBeTruthy());
  // abre a lição Crânio (mostra os arquivos dela)
  if (!screen.queryAllByText("A1").length) fireEvent.click(screen.getByRole("button", { name: "Abrir Crânio" }));
  await screen.findAllByText("A1");
  // #930: a sala agora chega com o arquivo do passo já aberto e a conversa fechada. Estes testes (de antes) partem
  // do jeito antigo — nenhuma aba e a conversa aberta —; o jeito novo tem os testes dele no fim do arquivo
  for (const b of screen.queryAllByRole("button", { name: /^Fechar .+\.\w+$/ })) fireEvent.click(b);
  // dez/2026: o "Tirar dúvida" do topo saiu; a conversa abre pelo botão Conversa
  if (!screen.queryByTestId("conversa")) fireEvent.click(screen.getByRole("button", { name: "Conversa" }));
  await waitFor(() => expect(screen.getAllByText("A1")).toHaveLength(1));
};

describe("a Aura numa janelinha", () => {
  beforeEach(() => localStorage.clear());
  const janela = () => screen.getByRole("region", { name: "Conversa da lição" });
  it("minimizar e expandir não desmontam a conversa (o Mapa da conversa depende dela); fechar desmonta", async () => {
    servidor("editor");
    await abrirSala();
    const conversa = screen.getByTestId("conversa");
    fireEvent.click(screen.getByRole("button", { name: "Expandir a conversa" }));
    expect(janela().dataset.tamanho).toBe("expandido");
    fireEvent.click(screen.getByRole("button", { name: "Voltar a conversa ao tamanho normal" }));
    fireEvent.click(screen.getByRole("button", { name: "Minimizar a conversa" }));
    expect(janela().dataset.tamanho).toBe("mini");
    expect(screen.getByTestId("conversa")).toBe(conversa);
    fireEvent.click(screen.getByRole("button", { name: "Abrir a janela da Aura" }));
    expect(janela().dataset.tamanho).toBe("normal");
    expect(screen.getByTestId("conversa")).toBe(conversa);
    fireEvent.click(screen.getByRole("button", { name: "Fechar a conversa" }));
    expect(screen.queryByTestId("conversa")).toBeNull();
  });
  it("com um mapa no centro a janelinha continua montada", async () => {
    servidor("editor");
    await abrirSala();
    cleanup();
    render(<SalaEstudo estudoId="e1" centro={<p>o mapa</p>} modoEstudo />);
    await screen.findByText("o mapa");
    fireEvent.click(screen.getByRole("button", { name: "Conversa" }));
    expect(screen.getByTestId("conversa")).toBeTruthy();
    expect(screen.getByText("o mapa")).toBeTruthy();
  });
});

describe("SalaEstudo ligada aos dados", () => {
  it("mostra o nome do autor só nos arquivos dos outros", async () => {
    servidor("editor");
    await abrirSala();
    const linha2 = screen.getByText("A2").closest("[data-arquivo]") as HTMLElement;
    expect(within(linha2).getByText("Ana")).toBeTruthy();
    const linha1 = screen.getByText("A1").closest("[data-arquivo]") as HTMLElement;
    expect(within(linha1).queryByText("Ana")).toBeNull();
  });

  it("leitor: sem menu nos nós, nada arrasta, sem Compartilhar; a conversa recebe o papel", async () => {
    servidor("leitor");
    await abrirSala();
    expect(screen.queryAllByRole("button", { name: /^Mais ações/ })).toHaveLength(0);
    expect(screen.queryByRole("button", { name: "Novo módulo" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Compartilhar" })).toBeNull();
    const linha = screen.getByText("A1").closest("[data-arquivo]") as HTMLElement;
    expect(linha.getAttribute("draggable")).toBe("false");
    expect(screen.getByTestId("conversa").dataset.papel).toBe("leitor");
  });

  it("editor: arrastar um arquivo pra outra lição chama a rota de mover", async () => {
    const chamadas = servidor("editor");
    await abrirSala();
    const linha = screen.getByText("A1").closest("[data-arquivo]") as HTMLElement;
    expect(linha.getAttribute("draggable")).toBe("true");
    const dados: Record<string, string> = {};
    const dataTransfer = { setData: (k: string, v: string) => { dados[k] = v; }, getData: (k: string) => dados[k] ?? "", effectAllowed: "" };
    fireEvent.dragStart(linha, { dataTransfer });
    const alvo = screen.getByRole("button", { name: "Coluna" }).parentElement as HTMLElement;
    fireEvent.dragOver(alvo, { dataTransfer });
    fireEvent.drop(alvo, { dataTransfer });
    await waitFor(() => expect(chamadas.find((c) => c.metodo === "PATCH")?.corpo).toEqual({ arquivoId: "a1", noId: "l2" }));
  });

  it("apagar a lição com 2 arquivos: confirma dizendo pra onde eles vão, e eles aparecem em Sem lugar", async () => {
    const chamadas = servidor("dono");
    await abrirSala();
    expect(screen.queryByRole("region", { name: "Sem lugar" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Mais ações: Crânio" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Apagar" }));
    expect(screen.getByText("2 arquivos vão para Sem lugar.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Apagar" }));
    const balde = await screen.findByRole("region", { name: "Sem lugar" });
    expect(within(balde).getByText("A1")).toBeTruthy();
    expect(within(balde).getByText("A2")).toBeTruthy();
    const put = chamadas.find((c) => c.metodo === "PUT")!;
    expect(put.corpo.rev).toBe(3);
    expect(put.corpo.arvore[0].filhos.map((n: NoEstudo) => n.id)).toEqual(["l2"]);
    // a conversa que salvava na lição apagada fica sem lugar (ela mesma pede "Escolha onde salvar")
    expect(screen.getByTestId("conversa").dataset.no).toBe("l1");
  });

  it("renomear e criar lição pelo menu do nó", async () => {
    const chamadas = servidor("editor");
    await abrirSala();
    fireEvent.click(screen.getByRole("button", { name: "Mais ações: Sistema esquelético" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Nova lição" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Nome da lição" }), { target: { value: "Membros" } });
    fireEvent.click(screen.getByRole("button", { name: "Criar" }));
    await screen.findByRole("button", { name: "Membros" });
    fireEvent.click(screen.getByRole("button", { name: "Mais ações: Coluna" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Renomear" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Novo nome" }), { target: { value: "Coluna vertebral" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await screen.findByRole("button", { name: "Coluna vertebral" });
    await waitFor(() => expect(chamadas.filter((c) => c.metodo === "PUT")).toHaveLength(2));
  });

  it("só o dono vê Compartilhar, que abre a busca de pessoas", async () => {
    servidor("dono");
    await abrirSala();
    // no computador ele mora na barra vertical ao lado da conversa (o do cabeçalho é só do celular)
    fireEvent.click(within(screen.getByRole("navigation", { name: "Barra da sala" })).getByRole("button", { name: "Compartilhar" }));
    expect(await screen.findByRole("dialog", { name: "Compartilhar" })).toBeTruthy();
  });

  it("o '+' da barra cria um bloco de notas na lição (leitor não vê o '+')", async () => {
    const chamadas = servidor("editor");
    await abrirSala();
    const barra = screen.getByRole("navigation", { name: "Barra da sala" });
    fireEvent.click(within(barra).getByRole("button", { name: "Criar na lição" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Bloco de notas/ }));
    await waitFor(() => expect(chamadas.some((c) => c.url === "/api/estudo/e1/arquivos" && c.metodo === "POST")).toBe(true));
    expect(chamadas.find((c) => c.url === "/api/estudo/e1/arquivos" && c.metodo === "POST")!.corpo).toMatchObject({ nome: "Notas.md", tipo: "texto", conteudo: "" });
    cleanup();
    servidor("leitor");
    await abrirSala();
    expect(within(screen.getByRole("navigation", { name: "Barra da sala" })).queryByRole("button", { name: "Criar na lição" })).toBeNull();
  });

  it("trocar de estudo remonta a sala: abas e lição do estudo de antes não vazam", async () => {
    servidor("editor");
    const { rerender } = render(<SalaEstudo estudoId="e1" />);
    await screen.findByRole("heading", { name: "Anatomia" });
    fireEvent.click(await screen.findByRole("button", { name: "A1" }));
    expect(screen.getByRole("tab", { name: "A1" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Coluna" }));
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => ok({
      estudo: { id: "e2", titulo: "Física", rev: 1, status: "rascunho", arvore: [{ id: "n1", tipo: "modulo", titulo: "Ótica", filhos: [{ id: "n2", tipo: "licao", titulo: "Luz", filhos: [] }] }] },
      arquivos: [], papel: "editor", eu: "eu1",
    }));
    rerender(<SalaEstudo estudoId="e2" />);
    await screen.findByRole("heading", { name: "Física" });
    expect(screen.queryByRole("tab")).toBeNull();
    // #930: a conversa começa fechada; o botão Conversa abre ela, na lição do estudo novo
    fireEvent.click(screen.getByRole("button", { name: "Conversa" }));
    expect(screen.getByTestId("conversa").dataset.no).toBe("n2");
  });

  it("a imagem do Studio que OUTRA pessoa salvou abre pela rota do estudo (não pela do Studio, que é só do dono)", async () => {
    servidor("leitor", [arq("a1"), arq("a3", { nome: "cranio.png", tipo: "imagem", conteudo: null, ref: { studio: "img1", kind: "image" }, autorId: "ana", autorNome: "Ana" })]);
    await abrirSala();
    fireEvent.click(screen.getByRole("button", { name: /cranio\.png/ }));
    expect(screen.getByRole("img", { name: "cranio.png" }).getAttribute("src")).toBe("/api/estudo/e1/arquivos/a3/conteudo?arquivo=1");
  });

  it("a conversa salva na lição escolhida na árvore", async () => {
    servidor("editor");
    await abrirSala();
    expect(screen.getByTestId("conversa").dataset.no).toBe("l1");
    fireEvent.click(screen.getByRole("button", { name: "Coluna" }));
    expect(screen.getByTestId("conversa").dataset.no).toBe("l2");
  });
});

describe("editar arquivo, estudo e a ordem dos nós", () => {
  it("leitor: sem menu do estudo nem do arquivo", async () => {
    servidor("leitor");
    await abrirSala();
    fireEvent.click(screen.getByRole("button", { name: "A1" }));
    expect(screen.queryByRole("button", { name: "Mais ações do estudo" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Mais ações do arquivo" })).toBeNull();
  });

  it("renomear um arquivo pelo menu do arquivo aberto: PATCH com o nome novo", async () => {
    const chamadas = servidor("editor");
    await abrirSala();
    fireEvent.click(screen.getByRole("button", { name: "A1" }));
    fireEvent.click(screen.getByRole("button", { name: "Mais ações do arquivo" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Renomear" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Novo nome do arquivo" }), { target: { value: "suturas.md" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(chamadas.find((c) => c.metodo === "PATCH")?.corpo).toEqual({ arquivoId: "a1", nome: "suturas.md" }));
    expect(screen.getByRole("heading", { name: "Suturas" })).toBeTruthy();
  });

  it("apagar um arquivo do Studio: some na hora com Desfazer, e só a linha do estudo sai depois do prazo (#896)", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const chamadas = servidor("editor", [arq("a1"), arq("a3", { nome: "mapa", tipo: "documento", conteudo: null, ref: { studio: "g1", kind: "guide" } })]);
      await abrirSala();
      fireEvent.click(screen.getByRole("button", { name: "mapa" }));
      fireEvent.click(screen.getByRole("button", { name: "Mais ações do arquivo" }));
      fireEvent.click(screen.getByRole("menuitem", { name: "Apagar" }));
      expect(screen.getByText("Arquivo “mapa” apagado")).toBeTruthy();
      expect(screen.queryByRole("tab", { name: "mapa" })).toBeNull();
      expect(screen.queryByRole("button", { name: "mapa" })).toBeNull();
      expect(chamadas.some((c) => c.metodo === "DELETE")).toBe(false);
      vi.advanceTimersByTime(DESFAZER_MS);
      await waitFor(() => expect(chamadas.find((c) => c.metodo === "DELETE")?.url).toBe("/api/estudo/e1/arquivos?arquivoId=a3"));
      expect(chamadas.some((c) => c.url.startsWith("/api/studio"))).toBe(false);
    } finally { vi.useRealTimers(); }
  });

  it("Desfazer devolve o arquivo e nada é apagado no servidor (#896)", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const chamadas = servidor("editor");
      await abrirSala();
      fireEvent.click(screen.getByRole("button", { name: "A1" }));
      fireEvent.click(screen.getByRole("button", { name: "Mais ações do arquivo" }));
      fireEvent.click(screen.getByRole("menuitem", { name: "Apagar" }));
      expect(screen.queryByRole("button", { name: "A1" })).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Desfazer" }));
      expect(screen.getByRole("button", { name: "A1" })).toBeTruthy();
      vi.advanceTimersByTime(DESFAZER_MS * 2);
      expect(chamadas.some((c) => c.metodo === "DELETE")).toBe(false);
    } finally { vi.useRealTimers(); }
  });

  it("Mover para…: muda o arquivo de lição sem arrastar (#896)", async () => {
    const chamadas = servidor("editor");
    await abrirSala();
    fireEvent.click(screen.getByRole("button", { name: "A1" }));
    fireEvent.click(screen.getByRole("button", { name: "Mais ações do arquivo" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Mover para…" }));
    expect(screen.getByText(/1.1 Crânio/).textContent).toContain("aqui");
    fireEvent.click(screen.getByRole("menuitem", { name: "1.2 Coluna" }));
    await waitFor(() => expect(chamadas.find((c) => c.metodo === "PATCH")?.corpo).toEqual({ arquivoId: "a1", noId: "l2" }));
  });

  it("setas trocam de aba e Delete fecha a aba (#896)", async () => {
    servidor("editor");
    await abrirSala();
    fireEvent.click(screen.getByRole("button", { name: "A1" }));
    fireEvent.click(screen.getByRole("button", { name: /A2/ }));
    const aba2 = screen.getByRole("tab", { name: "A2" });
    expect(aba2.getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(aba2, { key: "ArrowLeft" });
    expect(screen.getByRole("tab", { name: "A1" }).getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(screen.getByRole("tab", { name: "A1" }), { key: "Delete" });
    expect(screen.queryByRole("tab", { name: "A1" })).toBeNull();
  });

  it("com a conversa fechada, o vazio não repete o botão: a Conversa do topo abre (#926)", async () => {
    servidor("editor");
    await abrirSala();
    fireEvent.click(screen.getByRole("button", { name: "Conversa" }));
    expect(screen.queryByTestId("conversa")).toBeNull();
    expect(screen.queryByRole("button", { name: "Abrir a conversa" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Conversa" }));
    expect(screen.getByTestId("conversa")).toBeTruthy();
  });

  it("o arquivo que OUTRA pessoa pôs aparece marcado e com aviso (#896)", async () => {
    let arquivos = [arq("a1")];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (u: any, init?: any) => {
      if ((init?.method ?? "GET") === "GET" && String(u) === "/api/estudo/e1") return ok({ estudo: { id: "e1", titulo: "Anatomia", rev: 3, status: "rascunho", arvore: ARVORE }, arquivos, papel: "editor", eu: "eu1" });
      return ok({ ok: true });
    });
    await abrirSala();
    arquivos = [arq("a1"), arq("a4", { autorId: "ana", autorNome: "Ana" })];
    window.dispatchEvent(new Event("focus"));
    expect(await screen.findByText("Ana adicionou “a4.md” em Crânio")).toBeTruthy();
    const linha = screen.getByText("A4").closest("[data-arquivo]") as HTMLElement;
    expect(within(linha).getByText("Ana · agora")).toBeTruthy();
  });

  it("título longo: 1 linha com … (#930, o cabeçalho é uma linha só), e tocar mostra inteiro (#896)", async () => {
    servidor("editor");
    await abrirSala();
    const botao = screen.getByRole("button", { name: "Anatomia" });
    expect(botao.className).toContain("line-clamp-1");
    fireEvent.click(botao);
    expect(botao.getAttribute("aria-expanded")).toBe("true");
    expect(botao.className).not.toContain("line-clamp-1");
  });

  it("editor renomeia o estudo, mas não vê Apagar o estudo", async () => {
    const chamadas = servidor("editor");
    const mudou = vi.fn();
    render(<SalaEstudo estudoId="e1" onEstudoMudou={mudou} />);
    await screen.findByRole("heading", { name: "Anatomia" });
    fireEvent.click(screen.getByRole("button", { name: "Mais ações do estudo" }));
    expect(screen.queryByRole("menuitem", { name: "Apagar o estudo" })).toBeNull();
    fireEvent.click(screen.getByRole("menuitem", { name: "Renomear o estudo" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Nome do estudo" }), { target: { value: "Anatomia humana" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(await screen.findByRole("heading", { name: "Anatomia humana" })).toBeTruthy();
    await waitFor(() => expect(chamadas.find((c) => c.metodo === "PUT")?.corpo).toEqual({ titulo: "Anatomia humana" }));
    await waitFor(() => expect(mudou).toHaveBeenCalled());
  });

  it("dono apaga o estudo depois de confirmar (o texto diz que o Studio e os trabalhos ficam)", async () => {
    const chamadas = servidor("dono");
    const apagado = vi.fn();
    render(<SalaEstudo estudoId="e1" onEstudoApagado={apagado} />);
    await screen.findByRole("heading", { name: "Anatomia" });
    fireEvent.click(screen.getByRole("button", { name: "Mais ações do estudo" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Apagar o estudo" }));
    expect(screen.getByText("Apagar o estudo “Anatomia”?")).toBeTruthy();
    expect(screen.getByText("Os arquivos do Studio e os trabalhos não são apagados.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(chamadas.some((c) => c.metodo === "DELETE")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Mais ações do estudo" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Apagar o estudo" }));
    fireEvent.click(screen.getByRole("button", { name: "Apagar" }));
    await waitFor(() => expect(apagado).toHaveBeenCalled());
    expect(chamadas.find((c) => c.metodo === "DELETE")?.url).toBe("/api/estudo/e1");
  });

  it("Subir e Descer reordenam o nó entre os irmãos; na ponta a opção não aparece", async () => {
    const chamadas = servidor("editor");
    await abrirSala();
    fireEvent.click(screen.getByRole("button", { name: "Mais ações: Crânio" }));
    expect(screen.queryByRole("menuitem", { name: "Subir" })).toBeNull();
    fireEvent.click(screen.getByRole("menuitem", { name: "Descer" }));
    await waitFor(() => expect(chamadas.find((c) => c.metodo === "PUT")?.corpo.arvore[0].filhos.map((n: NoEstudo) => n.id)).toEqual(["l2", "l1"]));
    fireEvent.click(screen.getByRole("button", { name: "Mais ações: Crânio" }));
    expect(screen.queryByRole("menuitem", { name: "Descer" })).toBeNull();
    expect(screen.getByRole("menuitem", { name: "Subir" })).toBeTruthy();
    // o módulo sozinho na raiz não sobe nem desce
    fireEvent.keyDown(document, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Mais ações: Sistema esquelético" }));
    expect(screen.queryByRole("menuitem", { name: "Subir" })).toBeNull();
    expect(screen.queryByRole("menuitem", { name: "Descer" })).toBeNull();
  });
});

describe("a revisão na árvore (peça 2)", () => {
  it("lição ajustar mostra a marca própria e os problemas acima do arquivo", async () => {
    const arvore: NoEstudo[] = [{ id: "m1", tipo: "modulo", titulo: "Sistema esquelético", filhos: [
      { id: "l1", tipo: "licao", titulo: "Crânio", filhos: [], revisao: "ajustar", problemas: [{ arquivoId: "a1", texto: "Faltou o osso esfenoide." }, { texto: "Sem fonte." }] },
      { id: "l2", tipo: "licao", titulo: "Coluna", filhos: [], revisao: "agentes" },
    ] }];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (u: any) =>
      String(u) === "/api/estudo/e1" ? ok({ estudo: { id: "e1", titulo: "Anatomia", rev: 3, status: "em_revisao", arvore }, arquivos: [arq("a1")], papel: "editor", eu: "eu1", academico: false, curso: null })
        : ok({ ligado: true, curso: true }));
    render(<SalaEstudo estudoId="e1" />);
    // a 1ª leitura escolhe o Crânio e abre o caminho dele (o nome do arquivo aparece na árvore e na caixa dos ajustes)
    const arvoreNav = await screen.findByRole("navigation", { name: "Árvore do estudo" });
    await within(arvoreNav).findByText("A1");
    expect(screen.getByRole("img", { name: "Os agentes pediram ajustes" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "Revisada pelos agentes" })).toBeTruthy();
    fireEvent.click(within(arvoreNav).getByText("A1"));
    const caixa = screen.getByRole("region", { name: "Ajustes pedidos pelo revisor" });
    expect(within(caixa).getByText("O revisor pediu ajustes:")).toBeTruthy();
    expect(within(caixa).getByText("A1")).toBeTruthy();
    expect(within(caixa).getByText("Faltou o osso esfenoide.")).toBeTruthy();
    expect(within(caixa).getByText("Sem fonte.")).toBeTruthy();
    // a caixa vem antes do arquivo aberto
    const conteudo = screen.getByText("conteúdo a1");
    expect(caixa.compareDocumentPosition(conteudo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // outra lição escolhida: a caixa some
    fireEvent.click(screen.getByRole("button", { name: "Coluna" }));
    expect(screen.queryByRole("region", { name: "Ajustes pedidos pelo revisor" })).toBeNull();
  });
});

describe("a prévia /zz-estudo continua com o estudo de mentira", () => {
  it("abre sem rede, com o resumo do Crânio aberto e o chat de mentira", () => {
    const f = vi.spyOn(globalThis, "fetch");
    render(<SalaEstudo estudo={ESTUDO_EXEMPLO} />);
    expect(screen.getByRole("heading", { name: ESTUDO_EXEMPLO.titulo })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Resumo" })).toBeTruthy();
    expect(screen.getByText(/Estamos na lição Crânio/)).toBeTruthy();
    expect(screen.queryByTestId("conversa")).toBeNull();
    expect(screen.queryByRole("button", { name: "Compartilhar" })).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });
});

describe("Visor sem estudo (a prévia): o Abrir de antes", () => {
  const base = { id: "v1", noId: "l1", nome: "suturas", origem: "chat" as const, criadoEm: 0, conteudo: "" };
  it("artefato do Studio: botão Abrir → abrirDocumento com o tipo e o id do artefato", () => {
    render(<Visor a={{ ...base, tipo: "diagrama", ref: { studio: "art9" } }} arvore={ARVORE} />);
    fireEvent.click(screen.getByRole("button", { name: "Abrir" }));
    expect(abrirDocumento).toHaveBeenCalledWith(expect.objectContaining({ sala: "estudos", studioKind: "diagram", artifactId: "art9", titulo: "suturas", origem: "sala-estudo" }));
  });
  it("o kind guardado no ref vale mais que o tipo (documento de flashcards abre como flashcards)", () => {
    render(<Visor a={{ ...base, tipo: "documento", ref: { studio: "fc1", kind: "flashcards" } }} arvore={ARVORE} />);
    fireEvent.click(screen.getByRole("button", { name: "Abrir" }));
    expect(abrirDocumento).toHaveBeenCalledWith(expect.objectContaining({ studioKind: "flashcards", artifactId: "fc1" }));
  });
  it("linha antiga sem kind: documento cai no guia", () => {
    render(<Visor a={{ ...base, tipo: "documento", ref: { studio: "g1" } }} arvore={ARVORE} />);
    fireEvent.click(screen.getByRole("button", { name: "Abrir" }));
    expect(abrirDocumento).toHaveBeenCalledWith(expect.objectContaining({ studioKind: "guide", artifactId: "g1" }));
  });
  it("imagem do Studio: pela URL do arquivo do artefato", () => {
    render(<Visor a={{ ...base, tipo: "imagem", ref: { studio: "img7" } }} arvore={ARVORE} />);
    expect((screen.getByRole("img", { name: "suturas" }) as HTMLImageElement).getAttribute("src")).toBe("/api/studio/img7/file");
  });
  it("documento da pesquisa: Abrir leva ao editor do trabalho", () => {
    const tcc = vi.fn();
    render(<Visor a={{ ...base, tipo: "documento", ref: { research: "w1" } }} arvore={ARVORE} onAbrirTcc={tcc} />);
    fireEvent.click(screen.getByRole("button", { name: "Abrir" }));
    expect(tcc).toHaveBeenCalledWith("w1");
  });
  it("código guardado sem cerca vira bloco com a linguagem", () => {
    render(<Visor a={{ ...base, tipo: "codigo", lang: "python", conteudo: "print(1)" }} arvore={ARVORE} />);
    expect(screen.getByTestId("md").textContent).toBe("```python\nprint(1)\n```");
  });
});

describe("ajudas da sala (#896)", () => {
  it("destinosDaArvore: lições numeradas e pastas embaixo, na ordem", () => {
    const arvore: NoEstudo[] = [{ id: "m1", tipo: "modulo", titulo: "M", filhos: [
      { id: "l1", tipo: "licao", titulo: "Crânio", filhos: [{ id: "p1", tipo: "pasta", titulo: "Figuras", filhos: [] }] },
      { id: "l2", tipo: "licao", titulo: "Coluna", filhos: [] },
    ] }];
    expect(destinosDaArvore(arvore)).toEqual([
      { id: "l1", rotulo: "1.1 Crânio", nivel: 0 }, { id: "p1", rotulo: "Figuras", nivel: 1 }, { id: "l2", rotulo: "1.2 Coluna", nivel: 0 },
    ]);
  });
  it("quem perde o acesso: ninguém, uma pessoa, várias", () => {
    expect(avisoQuemPerde([])).toBeNull();
    expect(avisoQuemPerde(["Bia Souza"])).toBe("1 pessoa vai perder o acesso: Bia.");
    expect(avisoQuemPerde(["Ana Lima", "Bruno", "Carla Dias"])).toBe("3 pessoas vão perder o acesso: Ana, Bruno e Carla.");
    expect(listaDeNomes(["A", "B", "C", "D", "E"])).toBe("A, B, C e mais 2");
  });
});

describe("#926 — o meu progresso na sala", () => {
  function servidorProgresso(arvore: NoEstudo[], feitas: string[], papel = "editor") {
    const chamadas: { url: string; metodo: string; corpo?: any }[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (u: any, init?: any) => {
      const metodo = init?.method ?? "GET";
      const corpo = init?.body ? JSON.parse(init.body) : undefined;
      chamadas.push({ url: String(u), metodo, corpo });
      if (metodo === "GET" && String(u) === "/api/estudo/e1") return ok({ estudo: { id: "e1", titulo: "Anatomia", rev: 3, status: "rascunho", arvore }, arquivos: [], papel, eu: "eu1", feitas });
      if (metodo === "POST" && String(u) === "/api/estudo/e1/progresso") {
        feitas = corpo.feito ? [...new Set([...feitas, corpo.licaoId])] : feitas.filter((x) => x !== corpo.licaoId);
        return ok({ ok: true, feitas });
      }
      if (metodo === "PUT") return ok({ ok: true, rev: 4 });
      return ok({ ok: true });
    });
    return chamadas;
  }

  it("o topo conta os passos feitos e a sala abre na 1ª lição que falta", async () => {
    servidorProgresso(ARVORE, ["l1"]);
    render(<SalaEstudo estudoId="e1" />);
    // dez/2026: só a barrinha (o "1 de 2" fica para o leitor de tela) e o passo não se repete fora da árvore
    expect(await screen.findByRole("img", { name: "1 de 2 passos feitos" })).toBeTruthy();
    expect(screen.queryByText(/de 2 passos/)).toBeNull();
    expect(screen.queryByText(/lições revisadas/)).toBeNull();
    expect(screen.queryByText(/^Passo \d/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Tirar dúvida" })).toBeNull();
    expect(screen.getByLabelText("Legenda: feita, agora, depois")).toBeTruthy();
    // a engrenagem diz o estado pela cor (e só a de agora gira); o leitor de tela lê o estado em texto
    // os módulos abrem num efeito logo depois do topo: espera a lição aparecer
    expect((await screen.findAllByText("(feita)")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("(agora)").length).toBeGreaterThan(0);
    expect(document.querySelector('[data-engrenagem="feita"] .z-gira-agora')).toBeNull();
    expect(document.querySelector('[data-engrenagem="agora"] .z-gira-agora')).not.toBeNull();
    expect(screen.queryByRole("button", { name: /Concluí este passo/ })).toBeNull(); // dez/2026: o botão saiu
    // marcar é pela engrenagem da lição, na árvore
    expect(screen.getByRole("button", { name: "Marcar como feito: Coluna" }).getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByRole("button", { name: "Passo feito: Crânio (desmarcar)" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("a vista Resumo: a página da pessoa no lugar dos arquivos; Editar mostra a árvore e volta", async () => {
    servidorProgresso(ARVORE, ["l1"]);
    render(<SalaEstudo estudoId="e1" resumo={{ onEstudar: () => {} }} />);
    expect(await screen.findByText("1 de 2")).toBeTruthy();
    expect(document.querySelector("[data-resumo]")).not.toBeNull();
    expect(screen.queryByRole("navigation", { name: "Árvore do estudo" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Editar" }));
    expect(document.querySelector("[data-resumo]")).toBeNull();
    expect(screen.getByRole("navigation", { name: "Árvore do estudo" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Resumo" }));
    expect(document.querySelector("[data-resumo]")).not.toBeNull();
  });

  it("marcar o passo grava na conta e, sem mais lições, avisa que terminou", async () => {
    const chamadas = servidorProgresso(ARVORE, ["l1"]);
    render(<SalaEstudo estudoId="e1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Marcar como feito: Coluna" }));
    await waitFor(() => expect(chamadas.find((c) => c.metodo === "POST")?.corpo).toEqual({ licaoId: "l2", feito: true }));
    expect(await screen.findByText("Você terminou todas as lições deste estudo.")).toBeTruthy();
    expect(screen.getByRole("img", { name: "2 de 2 passos feitos" })).toBeTruthy();
    // e dá para desfazer, na mesma engrenagem
    fireEvent.click(await screen.findByRole("button", { name: "Passo feito: Coluna (desmarcar)" }));
    await waitFor(() => expect(chamadas.filter((c) => c.metodo === "POST").at(-1)?.corpo).toEqual({ licaoId: "l2", feito: false }));
    expect(await screen.findByRole("img", { name: "1 de 2 passos feitos" })).toBeTruthy();
  });

  it("concluir um passo com outro faltando leva para o próximo", async () => {
    servidorProgresso(ARVORE, []);
    render(<SalaEstudo estudoId="e1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Marcar como feito: Crânio" }));
    expect(await screen.findByText("Boa! Próximo: 1.2 Coluna")).toBeTruthy();
    // e a sala foi mesmo para a Coluna (não só o aviso): ela fica destacada na árvore
    await waitFor(() => expect(screen.getByRole("button", { name: "Coluna" }).getAttribute("aria-current")).toBe("step"));
    expect(screen.getByRole("button", { name: "Crânio" }).getAttribute("aria-current")).toBeNull();
  });

  it("se o servidor não guarda, volta atrás e avisa", async () => {
    servidorProgresso(ARVORE, []);
    render(<SalaEstudo estudoId="e1" />);
    const botao = await screen.findByRole("button", { name: "Marcar como feito: Crânio" });
    vi.mocked(globalThis.fetch).mockImplementationOnce(async () => ok({ erro: "x" }, 500));
    fireEvent.click(botao);
    expect(await screen.findByText("Não consegui guardar o seu progresso agora. Tente de novo.")).toBeTruthy();
    expect(screen.getByRole("img", { name: "0 de 2 passos feitos" })).toBeTruthy();
  });

  it("estudo sem lição: um caminho só — criar a 1ª (e o módulo)", async () => {
    const chamadas = servidorProgresso([], []);
    pedirTexto.mockResolvedValueOnce("Introdução");
    render(<SalaEstudo estudoId="e1" />);
    expect(await screen.findByText("Crie a 1ª lição para começar")).toBeTruthy();
    expect(screen.queryByText(/passos?$/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Criar a 1ª lição" }));
    await waitFor(() => expect(chamadas.find((c) => c.metodo === "PUT")).toBeTruthy());
    const arvore = chamadas.find((c) => c.metodo === "PUT")!.corpo.arvore as NoEstudo[];
    expect(arvore[0]).toMatchObject({ tipo: "modulo", titulo: "Módulo 1" });
    expect(arvore[0].filhos[0]).toMatchObject({ tipo: "licao", titulo: "Introdução" });
  });

  it("no celular a árvore abre pelo botão Lições", async () => {
    servidorProgresso(ARVORE, []);
    render(<SalaEstudo estudoId="e1" />);
    const botao = await screen.findByRole("button", { name: "Mostrar as lições" });
    const antes = screen.queryAllByRole("complementary").length;
    fireEvent.click(botao);
    // abriu a gaveta: mais uma árvore na tela, com a lição da árvore
    await waitFor(() => expect(screen.getAllByRole("complementary").length).toBe(antes + 1));
    expect(within(screen.getAllByRole("complementary").at(-1)!).getByText(/Coluna/)).toBeTruthy();
  });

  it("#936: a gaveta Lições fecha pelo × e com Esc", async () => {
    servidorProgresso(ARVORE, []);
    render(<SalaEstudo estudoId="e1" />);
    const botao = await screen.findByRole("button", { name: "Mostrar as lições" });
    fireEvent.click(botao);
    fireEvent.click(await screen.findByRole("button", { name: "Fechar as lições" }));
    expect(screen.queryByRole("complementary", { name: "Lições" })).toBeNull();
    fireEvent.click(botao);
    expect(screen.getByRole("complementary", { name: "Lições" })).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("complementary", { name: "Lições" })).toBeNull());
  });
});

describe("#930 — a sala igual ao desenho", () => {
  function servidor930(arvore: NoEstudo[], feitas: string[], arquivos: object[] = []) {
    const chamadas: { url: string; metodo: string; corpo?: any }[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (u: any, init?: any) => {
      const metodo = init?.method ?? "GET";
      const corpo = init?.body ? JSON.parse(init.body) : undefined;
      chamadas.push({ url: String(u), metodo, corpo });
      if (metodo === "GET" && String(u) === "/api/estudo/e1") return ok({ estudo: { id: "e1", titulo: "Anatomia", rev: 3, status: "rascunho", arvore }, arquivos, papel: "editor", eu: "eu1", feitas });
      if (metodo === "POST" && String(u) === "/api/estudo/e1/progresso") { feitas = [...new Set([...feitas, corpo.licaoId])]; return ok({ ok: true, feitas }); }
      if (metodo === "PUT") return ok({ ok: true, rev: 4 });
      return ok({ ok: true });
    });
    return chamadas;
  }
  const naColuna = (id: string, o: object = {}) => arq(id, { noId: "l2", ...o });

  it("a conversa começa fechada; a dúvida de DENTRO do texto abre ela com a pergunta começada", async () => {
    servidor930(ARVORE, [], [arq("a1", { conteudo: "Abertura.\n\n## Perceptron\nUm neurônio.\n\n## Backprop\nA regra da cadeia." })]);
    const artefatos = await import("@/lib/estudo/artefatos");
    const rascunho = vi.spyOn(artefatos, "rascunhoPraConversa");
    render(<SalaEstudo estudoId="e1" />);
    // um botãozinho depois de cada parte do texto (a abertura usa o nome do arquivo)
    const duvida = await screen.findByRole("button", { name: "Tirar dúvida sobre Backprop" });
    expect(screen.getByRole("button", { name: "Tirar dúvida sobre Perceptron" })).toBeTruthy();
    expect(screen.queryByTestId("conversa")).toBeNull();
    fireEvent.click(duvida);
    expect(screen.getByTestId("conversa")).toBeTruthy();
    expect(rascunho).toHaveBeenCalledWith("Sobre “Backprop”: ");
  });

  it("o arquivo do passo de agora já abre no meio (sem 'Escolha um arquivo')", async () => {
    servidor930(ARVORE, ["l1"], [arq("a1"), naColuna("c2", { createdAt: "2026-11-29T13:00:00.000Z" }), naColuna("c1")]);
    render(<SalaEstudo estudoId="e1" />);
    // o passo de agora é a Coluna (l2): abre o arquivo mais antigo dela
    expect((await screen.findByRole("tab", { name: "C1" })).getAttribute("aria-selected")).toBe("true");
    expect(screen.queryByText(/Escolha um arquivo na árvore/)).toBeNull();
  });

  it("concluir um passo abre o arquivo do próximo", async () => {
    servidor930(ARVORE, [], [arq("a1"), naColuna("c1")]);
    render(<SalaEstudo estudoId="e1" />);
    expect((await screen.findByRole("tab", { name: "A1" })).getAttribute("aria-selected")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Marcar como feito: Crânio" }));
    await waitFor(() => expect(screen.getByRole("tab", { name: "C1" }).getAttribute("aria-selected")).toBe("true"));
  });

  it("defeito A: Criar a 1ª lição abre o Módulo 1 e deixa a lição nova à vista", async () => {
    servidor930([], []);
    pedirTexto.mockResolvedValueOnce("Introdução");
    render(<SalaEstudo estudoId="e1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Criar a 1ª lição" }));
    // o módulo nasce aberto ("Fechar Módulo 1") e a lição aparece na árvore, marcada como a de agora
    expect(await screen.findByRole("button", { name: "Fechar Módulo 1" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Introdução" })).toBeTruthy();
    expect(screen.getAllByText("(agora)").length).toBeGreaterThan(0);
  });

  it("sem arquivo nenhum, a dica de arrastar não aparece", async () => {
    servidor930(ARVORE, []);
    render(<SalaEstudo estudoId="e1" />);
    await screen.findByRole("button", { name: "Marcar como feito: Crânio" });
    expect(screen.queryByText(/Arraste um arquivo/)).toBeNull();
  });

  it("o Voltar fica no cabeçalho; as vistas (só ícone) e o Conselho (no fim) ficam no lado esquerdo", async () => {
    servidor930(ARVORE, []);
    const mapaVivo = vi.fn(), conselho = vi.fn();
    const { Files, Network } = await import("lucide-react");
    render(<SalaEstudo estudoId="e1" voltar={<button type="button">← Estudos</button>}
      vistasLado={[{ id: "arquivos", rotulo: "Arquivos", Icone: Files, ativa: true, onClick: () => {} }, { id: "mapa-vivo", rotulo: "Mapa vivo", Icone: Network, ativa: false, onClick: mapaVivo }]}
      conselhoLado={{ ativo: false, onClick: conselho }} />);
    const topo = (await screen.findByRole("heading", { name: "Anatomia" })).closest("header")!;
    expect(within(topo).getByRole("button", { name: "← Estudos" })).toBeTruthy();
    expect(within(topo).getByRole("img", { name: "0 de 2 passos feitos" })).toBeTruthy();
    expect(within(topo).queryByRole("button", { name: "Mapa vivo" })).toBeNull();
    expect(within(topo).queryByRole("button", { name: "Conselho" })).toBeNull();
    const arvore = screen.getAllByRole("navigation", { name: "Árvore do estudo" })[0]!;
    const barra = within(arvore).getByRole("toolbar", { name: "Como ver o estudo" });
    const vivo = within(barra).getByRole("button", { name: "Mapa vivo" });
    expect(vivo.textContent).toBe(""); // só o ícone
    fireEvent.click(vivo);
    expect(mapaVivo).toHaveBeenCalled();
    // o Conselho é o último item da árvore
    const cons = within(arvore).getByRole("button", { name: "Conselho" });
    expect(cons.compareDocumentPosition(within(arvore).getByRole("button", { name: "Coluna" })) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    fireEvent.click(cons);
    expect(conselho).toHaveBeenCalled();
  });
});

describe("estudo gerado (fatia 2)", () => {
  it("lição vazia em geração: 'Gerando esta lição…' e pede prioridade uma vez", async () => {
    const chamadas: { url: string; metodo: string; corpo?: any }[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (u: any, init?: any) => {
      const metodo = init?.method ?? "GET";
      chamadas.push({ url: String(u), metodo, corpo: init?.body ? JSON.parse(init.body) : undefined });
      if (metodo === "GET" && String(u) === "/api/estudo/e1") return ok({
        estudo: { id: "e1", titulo: "API", rev: 1, status: "rascunho", arvore: ARVORE, coletivo: true, geracao: { estado: "gerando", total: 2, feitas: 0, falhas: 0, ordem: ["l1", "l2"] } },
        arquivos: [], papel: "dono", eu: "eu1",
      });
      if (metodo === "POST") return { ok: true, status: 204, json: async () => ({}) } as Response;
      return ok({ ok: true, pessoas: [], membros: [] });
    });
    render(<SalaEstudo estudoId="e1" />);
    expect(await screen.findByText("Gerando esta lição…")).toBeTruthy();
    await waitFor(() => expect(chamadas.filter((c) => c.url === "/api/estudo/e1/gerar/priorizar")).toHaveLength(1));
    expect(chamadas.find((c) => c.url === "/api/estudo/e1/gerar/priorizar")!.corpo).toEqual({ noId: "l1" });
  });
  it("lição que falhou: 'Não deu para gerar esta lição.'", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (u: any) => String(u) === "/api/estudo/e1" ? ok({
      estudo: { id: "e1", titulo: "API", rev: 1, status: "rascunho", arvore: ARVORE, coletivo: true, geracao: { estado: "pronto", total: 2, feitas: 1, falhas: 1, ordem: ["l1", "l2"], falharam: ["l1"] } },
      arquivos: [arq("a9", { noId: "l2" })], papel: "dono", eu: "eu1",
    }) : ok({ ok: true, pessoas: [], membros: [] }));
    render(<SalaEstudo estudoId="e1" />);
    expect(await screen.findByText("Não deu para gerar esta lição.")).toBeTruthy();
  });
});

describe("estudo coletivo abre no mapa (fatia 2)", () => {
  it("onColetivo uma vez quando o estudo lido é coletivo; estudo comum não chama", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (u: any) => String(u) === "/api/estudo/e1" ? ok({
      estudo: { id: "e1", titulo: "API", rev: 1, status: "rascunho", arvore: ARVORE, coletivo: true }, arquivos: [arq("a1")], papel: "dono", eu: "eu1",
    }) : ok({ ok: true, pessoas: [], membros: [] }));
    const onColetivo = vi.fn();
    render(<SalaEstudo estudoId="e1" onColetivo={onColetivo} />);
    await screen.findByRole("heading", { name: "API" });
    await waitFor(() => expect(onColetivo).toHaveBeenCalledTimes(1));
    cleanup(); vi.restoreAllMocks();
    servidor("dono");
    const comum = vi.fn();
    render(<SalaEstudo estudoId="e1" onColetivo={comum} />);
    await screen.findByRole("heading", { name: "Anatomia" });
    expect(comum).not.toHaveBeenCalled();
  });
});

describe("lição fora da geração (revisão final)", () => {
  it("lição criada à mão (fora da ordem) não mostra 'Gerando esta lição…' nem pede prioridade", async () => {
    const chamadas: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (u: any, init?: any) => {
      chamadas.push(`${init?.method ?? "GET"} ${String(u)}`);
      return String(u) === "/api/estudo/e1" ? ok({
        estudo: { id: "e1", titulo: "API", rev: 1, status: "rascunho", arvore: ARVORE, coletivo: true, geracao: { estado: "gerando", total: 1, feitas: 0, falhas: 0, ordem: ["l2"] } },
        arquivos: [], papel: "dono", eu: "eu1",
      }) : ok({ ok: true, pessoas: [], membros: [] });
    });
    render(<SalaEstudo estudoId="e1" />);
    await screen.findByRole("heading", { name: "API" });
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText("Gerando esta lição…")).toBeNull();
    expect(chamadas.some((c) => c.includes("/gerar/priorizar"))).toBe(false);
  });
});

describe("dez/2026 — a explicação abre primeiro no estudo gerado", () => {
  const ia = (id: string, nome: string, tipo: "texto" | "diagrama" | "codigo", criadoEm: number) => ({ id, noId: "l1", nome, tipo, conteudo: "x", origem: "ia" as const, criadoEm });
  it("ordemDeLeitura: explicação, desenho, código, vídeo, quiz; o que a pessoa criou não muda de lugar", () => {
    expect([ia("q", "Quiz — Crânio.md", "texto", 1), ia("v", "Vídeo — Crânio.md", "texto", 2), ia("c", "Exemplo — Crânio.tsx", "codigo", 3), ia("d", "Diagrama.diagrama", "diagrama", 4), ia("t", "Crânio.md", "texto", 5)]
      .sort((x, y) => ordemDeLeitura(x) - ordemDeLeitura(y)).map((a) => a.id)).toEqual(["t", "d", "c", "v", "q"]);
    expect(ordemDeLeitura({ origem: "voce", tipo: "texto", nome: "Quiz meu.md" })).toBe(0);
    // os estudos antigos (Quiz.md / Lição.md / Diagrama.diagrama) também abrem na lição
    expect(ordemDeLeitura({ origem: "ia", tipo: "texto", nome: "Quiz.md" })).toBe(4);
    expect(ordemDeLeitura({ origem: "ia", tipo: "texto", nome: "Lição.md" })).toBe(0);
  });
  it("primeiroArquivoDa: o quiz é mais antigo, mas quem abre é a explicação", () => {
    const arvore = [{ id: "m1", tipo: "modulo" as const, titulo: "M", filhos: [{ id: "l1", tipo: "licao" as const, titulo: "Crânio", filhos: [] }] }];
    expect(primeiroArquivoDa(arvore, [ia("q", "Quiz — Crânio.md", "texto", 1), ia("t", "Crânio.md", "texto", 5)], "l1")).toBe("t");
  });
});
