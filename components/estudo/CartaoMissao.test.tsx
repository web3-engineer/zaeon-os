// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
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
    fireEvent.click(screen.getByRole("button", { name: "Chamar o grupo" }));
    expect(screen.getByTestId("compartilhar").getAttribute("data-estudo")).toBe("e9");
    fireEvent.click(screen.getByRole("button", { name: "Abrir estudo" }));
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
});
