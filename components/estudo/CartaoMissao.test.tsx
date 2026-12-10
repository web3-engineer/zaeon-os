// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
vi.mock("./Compartilhar", () => ({ default: ({ estudoId }: { estudoId: string }) => <div data-testid="compartilhar" data-estudo={estudoId} /> }));
import CartaoMissao from "./CartaoMissao";

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });

function servidor(gerar: () => Response | Promise<Response> = () => json({ ok: true, id: "e9", dominio: "hardware", titulo: "Estação meteorológica" })) {
  const chamadas: { url: string; metodo: string; corpo?: any }[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (u: any, init?: any) => {
    const metodo = init?.method ?? "GET";
    chamadas.push({ url: String(u), metodo, corpo: init?.body ? JSON.parse(init.body) : undefined });
    if (String(u) === "/api/estudo/sugestoes") return json({ sugestoes: [{ tema: "Programas Anchor", porque: "você estudou Solana" }] });
    if (String(u) === "/api/estudo/gerar") return gerar();
    return json({});
  });
  return chamadas;
}
const chip = (nome: string) => screen.getByRole("radio", { name: nome });
const digitar = (t: string) => fireEvent.change(screen.getByLabelText("Tema do estudo"), { target: { value: t } });

describe("CartaoMissao", () => {
  it("digitar marca o chip pelo tema 400 ms depois; escolher à mão trava a escolha", async () => {
    servidor();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<CartaoMissao onCriado={vi.fn()} onFechar={vi.fn()} />);
    digitar("Estação com ESP32");
    expect(chip("Hardware").getAttribute("aria-checked")).toBe("false");
    await act(async () => { vi.advanceTimersByTime(450); });
    expect(chip("Hardware").getAttribute("aria-checked")).toBe("true");
    fireEvent.click(chip("Saúde"));
    digitar("Estação com ESP32 e anatomia do API react");
    await act(async () => { vi.advanceTimersByTime(450); });
    expect(chip("Saúde").getAttribute("aria-checked")).toBe("true");
  });
  it("sugestão clicada vai pro campo", async () => {
    servidor();
    render(<CartaoMissao onCriado={vi.fn()} onFechar={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: /Programas Anchor/ }));
    expect((screen.getByLabelText("Tema do estudo") as HTMLTextAreaElement).value).toBe("Programas Anchor");
  });
  it("gerar: 2 letras desabilita; clique duplo manda UM POST com tema e domínio; pronto abre o estudo", async () => {
    let soltar!: (r: Response) => void;
    const chamadas = servidor(() => new Promise<Response>((r) => { soltar = r; }));
    const onCriado = vi.fn();
    render(<CartaoMissao onCriado={onCriado} onFechar={vi.fn()} />);
    digitar("ab");
    const botao = screen.getByRole("button", { name: "Gerar estudo ▸" });
    expect((botao as HTMLButtonElement).disabled).toBe(true);
    digitar("Estação com ESP32");
    fireEvent.click(chip("Hardware"));
    fireEvent.click(botao); fireEvent.click(botao);
    expect(await screen.findByText("Traçando o estudo…")).toBeTruthy();
    await act(async () => { soltar(json({ ok: true, id: "e9", dominio: "hardware", titulo: "Estação meteorológica" })); });
    const posts = chamadas.filter((c) => c.url === "/api/estudo/gerar");
    expect(posts).toHaveLength(1);
    expect(posts[0].corpo).toEqual({ tema: "Estação com ESP32", dominio: "hardware" });
    expect(await screen.findByText("Estação meteorológica")).toBeTruthy();
    expect(screen.queryByTestId("compartilhar")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Chamar o grupo" }));
    expect(screen.getByTestId("compartilhar").getAttribute("data-estudo")).toBe("e9");
    fireEvent.click(screen.getByRole("button", { name: "Abrir estudo ▸" }));
    expect(onCriado).toHaveBeenCalledWith("e9");
  });
  it("429: a mensagem do servidor e 'Tentar de novo'", async () => {
    servidor(() => json({ error: "Você já gerou 2 estudos hoje." }, 429));
    render(<CartaoMissao onCriado={vi.fn()} onFechar={vi.fn()} />);
    digitar("Anatomia do crânio");
    fireEvent.click(screen.getByRole("button", { name: "Gerar estudo ▸" }));
    expect(await screen.findByText("Você já gerou 2 estudos hoje.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Tentar de novo" })).toBeTruthy();
  });
});

describe("CartaoMissao — o domínio (revisão final)", () => {
  it("sem escolha à mão, o pedido NÃO leva o domínio (o servidor detecta com o modelo)", async () => {
    const chamadas = servidor();
    render(<CartaoMissao onCriado={vi.fn()} onFechar={vi.fn()} />);
    digitar("Jogo em Godot");
    fireEvent.click(screen.getByRole("button", { name: "Gerar estudo ▸" }));
    await screen.findByRole("button", { name: "Abrir estudo ▸" });
    expect(chamadas.find((c) => c.url === "/api/estudo/gerar")!.corpo).toEqual({ tema: "Jogo em Godot" });
  });
});
