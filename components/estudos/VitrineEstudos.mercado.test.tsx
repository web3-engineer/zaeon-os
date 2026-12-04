// @vitest-environment jsdom
/**
 * Marketplace na devnet · a ORDEM da compra na vitrine: "comprar" abre o checkout (nada de forja), paga, a rede
 * confirma — e só ENTÃO a carta gira, é prensada e forjada; no fim, conectada. Só 7 itens ficam grátis.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, within } from "@testing-library/react";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useSearchParams: () => new URLSearchParams(), usePathname: () => "/research-lab" }));
import VitrineEstudos from "./VitrineEstudos";

const K = "k".repeat(24);
let rotas: Record<string, { status: number; body: any }>;
let chamadas: { url: string; metodo: string; body?: any }[];
beforeEach(() => {
  localStorage.clear();
  chamadas = [];
  rotas = {
    "GET /api/estudos/vitrine": { status: 200, body: { itens: [], ajustes: [], mercado: true } },
    "GET /api/mercado/compras": { status: 200, body: { itens: [], cursos: [] } },
    "GET /api/mercado/carteira": { status: 200, body: { endereco: "Zae1111111111111111111111111111111111111111", saldoSol: 0.5, abastecida: "tesouro", explorer: "https://solscan.io/x" } },
    "POST /api/mercado/checkout": { status: 201, body: { compraId: K, usd: 20, sol: 0.25, lamports: "250000000", expiraEm: "x" } },
    [`POST /api/mercado/checkout/${K}/pagar`]: { status: 200, body: { assinatura: "s".repeat(88) } },
    [`POST /api/mercado/checkout/${K}/confirmar`]: { status: 200, body: { status: "confirmada", explorer: "https://explorer.solana.com/tx/sss?cluster=devnet" } },
  };
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const metodo = init?.method ?? "GET";
    const u = String(url).split("?")[0];
    chamadas.push({ url: u, metodo, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    const r = rotas[`${metodo} ${u}`] ?? { status: 404, body: {} };
    return { ok: r.status < 400, status: r.status, json: async () => r.body };
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); });

const cartaDe = (titulo: string) => screen.getAllByText(titulo).map((n) => n.closest(".vt-card") as HTMLElement).find(Boolean)!;

describe("vitrine · catálogo pago na devnet", () => {
  it("item pago: preço em US$ e 'comprar' abre o CHECKOUT, sem forjar nada antes de pagar", async () => {
    render(<VitrineEstudos />);
    await waitFor(() => expect(chamadas.some((c) => c.url === "/api/mercado/compras")).toBe(true));
    const carta = await waitFor(() => cartaDe("Engenharia reversa do PS5"));
    expect(within(carta).getByText(/US\$ \d+ · devnet/)).toBeTruthy();
    fireEvent.click(within(carta).getByRole("button", { name: /comprar Engenharia reversa do PS5/ }));
    expect(await screen.findByRole("dialog", { name: /Comprar Engenharia reversa do PS5/ })).toBeTruthy();
    expect(document.querySelector(".vt-claim")).toBeNull();   // a forja não começou
  });
  it("pagou e a rede confirmou → aí sim a carta é forjada (com o recibo) e termina conectada", async () => {
    render(<VitrineEstudos />);
    await waitFor(() => expect(chamadas.some((c) => c.url === "/api/mercado/compras")).toBe(true));
    const carta = await waitFor(() => cartaDe("Engenharia reversa do PS5"));
    fireEvent.click(within(carta).getByRole("button", { name: /comprar Engenharia reversa do PS5/ }));
    fireEvent.click(await screen.findByRole("button", { name: /Pagar com a carteira Zaeon/ }));
    const ritual = await waitFor(() => { const r = document.querySelector(".vt-claim"); if (!r) throw new Error("sem forja ainda"); return r as HTMLElement; });
    expect(chamadas.some((c) => c.url.endsWith("/confirmar"))).toBe(true);   // a forja veio DEPOIS da confirmação
    expect(ritual.className).toContain("forja");
    expect(within(ritual).getByText(/pago na devnet/)).toBeTruthy();
    expect(chamadas.find((c) => c.url === "/api/mercado/checkout")!.body).toEqual({ item: "ps5-rev", carteira: "zaeon" });
    // o ritual corre (gira até a frente, prensa, Tron, desintegra) e a carta fica conectada. É tempo de relógio de verdade
    // (~4 s aqui); no CI carregado chega ao dobro, e o limite de 8 s estourava
    await waitFor(() => expect(screen.getByRole("dialog", { name: /Engenharia reversa do PS5 conectado/ })).toBeTruthy(), { timeout: 15000 });
    expect(JSON.parse(localStorage.getItem("zaeon.vitrine.conectados") || "[]")).toContain("ps5-rev");
  }, 20000);
  it("um dos 7 grátis continua grátis (plug direto, sem checkout)", async () => {
    render(<VitrineEstudos />);
    await waitFor(() => expect(chamadas.some((c) => c.url === "/api/mercado/compras")).toBe(true));
    const carta = await waitFor(() => cartaDe("Octa Code"));
    expect(within(carta).queryByText(/· devnet/)).toBeNull();
  });
  it("curso de AUTOR: pagou e confirmou → a carta é forjada e, no fim, o curso abre", async () => {
    const curso = { id: "curso-autor-contas", titulo: "Contas na Solana", subtitulo: "x", tipo: "curso", execucao: "dyom", modelo: "chip", autor: "Ana", raridade: "rara", profundidade: 40, preco: 0, precoUsd: 10, fracoes: { total: 1, vendidas: 0 }, selos: { supervisionado: false, linksOk: true, codigoPrivado: false }, entrega: [], tags: [], cursoAutor: { slug: "contas" } };
    rotas["GET /api/estudos/vitrine"] = { status: 200, body: { itens: [curso], ajustes: [], mercado: true } };
    rotas["GET /api/mercado/cursos/contas"] = { status: 200, body: { comprado: false, souAutor: false, curso: { titulo: "Contas na Solana", modulos: [] }, aprovados: [] } };
    render(<VitrineEstudos />);
    const carta = await waitFor(() => cartaDe("Contas na Solana"));
    fireEvent.click(within(carta).getByRole("button", { name: /comprar Contas na Solana/ }));
    fireEvent.click(await screen.findByRole("button", { name: /Pagar com a carteira Zaeon/ }));
    const ritual = await waitFor(() => { const r = document.querySelector(".vt-claim"); if (!r) throw new Error("sem forja ainda"); return r as HTMLElement; });
    expect(within(ritual).getByText(/pago na devnet/)).toBeTruthy();
    expect(chamadas.find((c) => c.url === "/api/mercado/checkout")!.body).toEqual({ slug: "contas", carteira: "zaeon" });
    await waitFor(() => expect(document.querySelector(".vt-claim")).toBeNull(), { timeout: 15000 });
    expect(screen.queryByRole("dialog", { name: /conectado/ })).toBeNull();   // não é o "depois do plug": é o curso
    await waitFor(() => expect(chamadas.filter((c) => c.url === "/api/mercado/cursos/contas").length).toBeGreaterThan(1));
  }, 20000);
});

describe("vitrine · curso do estudo revisado pelos agentes", () => {
  const curso = { id: "curso-estudo-fisica-x7k2", titulo: "Física do átomo", subtitulo: "x", tipo: "curso", execucao: "dyom", modelo: "livro", autor: "Ana", raridade: "rara", profundidade: 50, preco: 0, precoUsd: 9, fracoes: { total: 1, vendidas: 0 }, selos: { supervisionado: false, linksOk: true, codigoPrivado: false, revisadoPorAgentes: true }, entrega: [], tags: [], cursoEstudo: { slug: "fisica-x7k2" } };
  const PREVIA = { slug: "fisica-x7k2", titulo: "Física do átomo", resumo: "r", autor: "Ana", precoUsd: 9, arvore: [], licoes: 2, arquivos: 2 };
  beforeEach(() => {
    rotas["GET /api/estudos/vitrine"] = { status: 200, body: { itens: [curso], ajustes: [], mercado: true } };
    rotas["GET /api/mercado/estudos/fisica-x7k2"] = { status: 200, body: { "prévia": PREVIA, acesso: "nao" } };
  });
  it("card do curso do estudo mostra o selo revisado por agentes e o preço", async () => {
    render(<VitrineEstudos />);
    const carta = await waitFor(() => cartaDe("Física do átomo"));
    expect(within(carta).getByRole("img", { name: "Revisado pelos agentes" })).toBeTruthy();
    expect(within(carta).getByText(/US\$ 9 · devnet/)).toBeTruthy();
  });
  it("comprar abre o Checkout com estudo", async () => {
    render(<VitrineEstudos />);
    const carta = await waitFor(() => cartaDe("Física do átomo"));
    fireEvent.click(within(carta).getByRole("button", { name: /comprar Física do átomo/ }));
    expect(await screen.findByText(/90% vai pro autor/)).toBeTruthy();
    fireEvent.click(await screen.findByRole("button", { name: /Pagar com a carteira Zaeon/ }));
    await waitFor(() => expect(chamadas.some((c) => c.url === "/api/mercado/checkout")).toBe(true));
    expect(chamadas.find((c) => c.url === "/api/mercado/checkout")!.body).toEqual({ estudo: "fisica-x7k2", carteira: "zaeon" });
  });
  it("comprado e retirado da vitrine: o card mínimo (compras.estudosRetirados) abre o leitor; sem compra não aparece", async () => {
    const velho = { ...curso, id: "curso-estudo-velho-a1b2", titulo: "Química antiga", cursoEstudo: { slug: "velho-a1b2", retirado: true } };
    rotas["GET /api/mercado/estudos/velho-a1b2"] = { status: 200, body: { "prévia": { ...PREVIA, slug: "velho-a1b2", titulo: "Química antiga" }, acesso: "comprou", cursoId: `estudo:${"c".repeat(24)}`, arquivos: [], provas: {} } };
    rotas["GET /api/mercado/compras"] = { status: 200, body: { itens: [], cursos: [], estudos: ["velho-a1b2"], estudosRetirados: [velho] } };
    render(<VitrineEstudos />);
    const carta = await waitFor(() => cartaDe("Química antiga"));
    expect(within(carta).getByText("retirado da vitrine")).toBeTruthy();
    expect(within(carta).getByRole("img", { name: "Revisado pelos agentes" })).toBeTruthy();
    expect(within(carta).queryByRole("button", { name: /comprar/ })).toBeNull();
    fireEvent.click(within(carta).getByRole("button", { name: /abrir curso/ }));
    expect(await screen.findByRole("dialog", { name: "Química antiga" })).toBeTruthy();
    expect(chamadas.some((c) => c.url === "/api/mercado/estudos/velho-a1b2")).toBe(true);
  });
  it("sem compra: nenhum card retirado na vitrine", async () => {
    rotas["GET /api/mercado/compras"] = { status: 200, body: { itens: [], cursos: [], estudos: [] } };
    render(<VitrineEstudos />);
    await waitFor(() => cartaDe("Física do átomo"));
    expect(screen.queryByText("retirado da vitrine")).toBeNull();
  });
  it("já comprado (compras.estudos) → ▶ abrir curso abre o leitor do curso", async () => {
    rotas["GET /api/mercado/compras"] = { status: 200, body: { itens: [], cursos: [], estudos: ["fisica-x7k2"] } };
    render(<VitrineEstudos />);
    const botao = await screen.findByRole("button", { name: /abrir curso/ });
    fireEvent.click(botao);
    expect(await screen.findByRole("dialog", { name: "Física do átomo" })).toBeTruthy();
    expect(chamadas.some((c) => c.url === "/api/mercado/estudos/fisica-x7k2")).toBe(true);
  });
});
