// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
vi.mock("./Compartilhar", () => ({ default: ({ estudoId }: { estudoId: string }) => <div data-testid="compartilhar" data-estudo={estudoId} /> }));
import CartaoMissao from "./CartaoMissao";
import AvisoDeGeracao from "./AvisoDeGeracao";
import { dispensarGeracao, geracaoAtual } from "./geracaoEmCurso";

afterEach(() => { cleanup(); dispensarGeracao(); vi.restoreAllMocks(); vi.useRealTimers(); });
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });

function servidor(gerar: () => Response | Promise<Response> = () => json({ ok: true, id: "e9", dominio: "hardware", titulo: "Estação meteorológica" })) {
  const chamadas: { url: string; metodo: string; corpo?: any }[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (u: any, init?: any) => {
    const metodo = init?.method ?? "GET";
    chamadas.push({ url: String(u), metodo, corpo: init?.body ? JSON.parse(init.body) : undefined });
    if (String(u) === "/api/estudo/sugestoes") return json({ sugestoes: [{ tema: "Programas Anchor", porque: "você estudou Solana" }] });
    if (String(u) === "/api/estudo/gerar") return gerar();
    if (String(u) === "/api/estudo/e9/chamada") return json({ url: "/chamada/e9?convite=tok.mac" });
    return json({});
  });
  return chamadas;
}
const digitar = (t: string) => fireEvent.change(screen.getByLabelText("Tema do estudo"), { target: { value: t } });

describe("CartaoMissao (minimalista)", () => {
  it("só o campo e o botão: sem etiquetas de tipo, sem fases, sem sugestões, sem pedir nada ao abrir", () => {
    const chamadas = servidor();
    render(<CartaoMissao onCriado={vi.fn()} onFechar={vi.fn()} />);
    expect(screen.getByRole("dialog", { name: "Novo estudo do grupo" })).toBeTruthy();
    expect(screen.getByText("O que você quer estudar?")).toBeTruthy();
    expect(screen.queryAllByRole("radio")).toHaveLength(0);
    expect(screen.queryByRole("list")).toBeNull();
    expect(screen.queryByText(/Cartão de missão|Sugestões|Fundamento|Prova de conceito/)).toBeNull();
    expect(screen.getAllByRole("button").map((b) => b.textContent || b.getAttribute("aria-label"))).toEqual(["Fechar", "Gerar estudo"]);
    // a bandeja do convite já está à vista, sem link ainda (o estudo não existe) e sem pedir nada
    // sem exemplo no campo e sem a bandeja antes da hora: ela vem com o link, no cartão do estudo criado
    expect((screen.getByRole("textbox", { name: "Tema do estudo" }) as HTMLTextAreaElement).placeholder).toBe("");
    expect(screen.queryByRole("region", { name: "Chamar seus amigos pra estudar" })).toBeNull();
    expect(screen.queryByLabelText("Link de convite")).toBeNull();
    expect(chamadas).toHaveLength(0);
  });
  it("gerar: 2 letras desabilita; clique duplo manda UM POST só com o tema; pronto abre o estudo", async () => {
    let soltar!: (r: Response) => void;
    const chamadas = servidor(() => new Promise<Response>((r) => { soltar = r; }));
    const onCriado = vi.fn();
    render(<CartaoMissao onCriado={onCriado} onFechar={vi.fn()} />);
    digitar("ab");
    const botao = screen.getByRole("button", { name: "Gerar estudo" });
    expect((botao as HTMLButtonElement).disabled).toBe(true);
    digitar("Estação com ESP32");
    fireEvent.click(botao); fireEvent.click(botao);
    expect(await screen.findByText("Montando o estudo…")).toBeTruthy();
    await act(async () => { soltar(json({ ok: true, id: "e9", dominio: "hardware", titulo: "Estação meteorológica" })); });
    const posts = chamadas.filter((c) => c.url === "/api/estudo/gerar");
    expect(posts).toHaveLength(1);
    expect(posts[0].corpo).toEqual({ tema: "Estação com ESP32" });
    expect(await screen.findByText("Estação meteorológica")).toBeTruthy();
    expect(screen.queryByTestId("compartilhar")).toBeNull();
    // a bandeja: o link de convite chega sozinho (um POST só, sem trocar) e copia
    const campo = (await screen.findByLabelText("Link de convite")) as HTMLInputElement;
    expect(campo.value).toBe(`${window.location.origin}/chamada/e9?convite=tok.mac`);
    const links = chamadas.filter((c) => c.url === "/api/estudo/e9/chamada");
    expect(links).toEqual([{ url: "/api/estudo/e9/chamada", metodo: "POST", corpo: {} }]);
    const escrever = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: escrever } });
    fireEvent.click(screen.getByRole("button", { name: "Copiar link" }));
    expect(await screen.findByRole("button", { name: "Link copiado" })).toBeTruthy();
    expect(escrever).toHaveBeenCalledWith(campo.value);
    fireEvent.click(screen.getByRole("button", { name: "Chamar pelo nome" }));
    expect(screen.getByTestId("compartilhar").getAttribute("data-estudo")).toBe("e9");
    fireEvent.click(screen.getByRole("button", { name: "Iniciar estudo" }));
    expect(onCriado).toHaveBeenCalledWith("e9");
  });
  it("429: a mensagem do servidor e 'Tentar de novo'", async () => {
    servidor(() => json({ error: "Você já gerou 2 estudos hoje." }, 429));
    render(<CartaoMissao onCriado={vi.fn()} onFechar={vi.fn()} />);
    digitar("Anatomia do crânio");
    fireEvent.click(screen.getByRole("button", { name: "Gerar estudo" }));
    expect(await screen.findByText("Você já gerou 2 estudos hoje.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Tentar de novo" })).toBeTruthy();
  });
  it("o link falhou: a bandeja oferece tentar de novo, e o estudo abre do mesmo jeito", async () => {
    const chamadas = servidor();
    vi.mocked(globalThis.fetch).mockImplementation(async (u: any, init?: any) => {
      chamadas.push({ url: String(u), metodo: init?.method ?? "GET" });
      if (String(u) === "/api/estudo/gerar") return json({ ok: true, id: "e9", titulo: "Estação" });
      return json({ error: "Not found" }, 404);
    });
    const onCriado = vi.fn();
    render(<CartaoMissao onCriado={onCriado} onFechar={vi.fn()} />);
    digitar("Estação com ESP32");
    fireEvent.click(screen.getByRole("button", { name: "Gerar estudo" }));
    expect(await screen.findByText("Não deu para criar o link agora.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Tentar de novo" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Iniciar estudo" }));
    expect(onCriado).toHaveBeenCalledWith("e9");
  });
  it("sair da tela de espera NÃO para a geração: o cartão fecha, o pedido segue e o aviso leva ao estudo", async () => {
    let soltar!: (r: Response) => void;
    const chamadas = servidor(() => new Promise<Response>((r) => { soltar = r; }));
    const onFechar = vi.fn(), onAbrir = vi.fn(), aoCriar = vi.fn();
    const { unmount } = render(<CartaoMissao onCriado={vi.fn()} onFechar={onFechar} />);
    digitar("Estação com ESP32");
    fireEvent.click(screen.getByRole("button", { name: "Gerar estudo" }));
    expect(await screen.findByText("Gerando o seu estudo")).toBeTruthy();
    // dá para sair de três jeitos (botão, X, Esc); nenhum cancela o pedido
    fireEvent.click(screen.getByRole("button", { name: "Sair e deixar gerando" }));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onFechar).toHaveBeenCalledTimes(2);
    unmount();
    expect(geracaoAtual()).toMatchObject({ fase: "montando", tema: "Estação com ESP32" });
    render(<AvisoDeGeracao onVer={vi.fn()} onAbrir={onAbrir} aoCriar={aoCriar} />);
    expect(screen.getByRole("status").textContent).toContain("Gerando o estudo “Estação com ESP32”");
    await act(async () => { soltar(json({ ok: true, id: "e9", titulo: "Estação meteorológica" })); });
    expect(chamadas.filter((c) => c.url === "/api/estudo/gerar")).toHaveLength(1);
    expect(screen.getByRole("status").textContent).toContain("“Estação meteorológica” foi criado");
    expect(aoCriar).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Abrir" }));
    expect(onAbrir).toHaveBeenCalledWith("e9");
    expect(geracaoAtual()).toBeNull();
  });
  it("reabrir o cartão no meio mostra a geração em curso, e as lições vão sendo contadas", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const chamadas = servidor();
    vi.mocked(globalThis.fetch).mockImplementation(async (u: any, init?: any) => {
      chamadas.push({ url: String(u), metodo: init?.method ?? "GET" });
      if (String(u) === "/api/estudo/gerar") return json({ ok: true, id: "e9", titulo: "Estação" });
      if (String(u) === "/api/estudo/e9") return json({ estudo: { geracao: { estado: "gerando", total: 4, feitas: 1, falhas: 0 }, arvore: [{ tipo: "modulo", titulo: "M", filhos: [{ tipo: "licao", titulo: "Sensores", filhos: [] }] }] } });
      return json({ url: "/chamada/e9?convite=t.m" });
    });
    const { unmount } = render(<CartaoMissao onCriado={vi.fn()} onFechar={vi.fn()} />);
    digitar("Estação com ESP32");
    fireEvent.click(screen.getByRole("button", { name: "Gerar estudo" }));
    expect(await screen.findByText("Estudo criado")).toBeTruthy();
    unmount();
    render(<CartaoMissao onCriado={vi.fn()} onFechar={vi.fn()} />);
    expect(screen.getByText("Estudo criado")).toBeTruthy();
    await act(async () => { await vi.advanceTimersByTimeAsync(5100); });
    expect(await screen.findByText("1 de 4 lições escritas. Você já pode começar.")).toBeTruthy();
    expect(geracaoAtual()).toMatchObject({ fase: "escrevendo", licoes: ["Sensores"] });
  });
});
