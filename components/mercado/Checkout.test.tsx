// @vitest-environment jsdom
/** Marketplace · o checkout: carteira Zaeon em um clique (abrir → pagar → confirmar), com o link do explorer. */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import Checkout from "./Checkout";

let rotas: Record<string, { status: number; body: any }>;
let chamadas: { url: string; metodo: string; body?: any }[];
beforeEach(() => {
  chamadas = [];
  rotas = {
    "GET /api/mercado/cursos/contas": { status: 200, body: { comprado: false, souAutor: false } },
    "GET /api/mercado/carteira": { status: 200, body: { endereco: "Zae1111111111111111111111111111111111111111", saldoSol: 0.5, abastecida: "tesouro", explorer: "https://solscan.io/x" } },
    "POST /api/mercado/checkout": { status: 201, body: { compraId: "k".repeat(24), usd: 10, sol: 0.125, lamports: "125000000", expiraEm: "x" } },
    [`POST /api/mercado/checkout/${"k".repeat(24)}/pagar`]: { status: 200, body: { assinatura: "s".repeat(88) } },
    [`POST /api/mercado/checkout/${"k".repeat(24)}/confirmar`]: { status: 200, body: { status: "confirmada", explorer: "https://explorer.solana.com/tx/sss?cluster=devnet" } },
  };
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const metodo = init?.method ?? "GET";
    chamadas.push({ url: String(url), metodo, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    const r = rotas[`${metodo} ${url}`] ?? { status: 404, body: {} };
    return { ok: r.status < 400, status: r.status, json: async () => r.body };
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("<Checkout />", () => {
  it("carteira Zaeon: abre o checkout, paga, confirma na devnet e mostra o explorer", async () => {
    const comprado = vi.fn();
    render(<Checkout slug="contas" titulo="Contas na Solana" precoUsd={10} onComprado={comprado} onFechar={() => {}} />);
    fireEvent.click(await screen.findByRole("button", { name: /Pagar com a carteira Zaeon/ }));
    expect(await screen.findByText(/Pago na devnet/)).toBeTruthy();
    const ordem = chamadas.filter((c) => c.metodo === "POST").map((c) => c.url.split("/").pop());
    expect(ordem).toEqual(["checkout", "pagar", "confirmar"]);
    expect(chamadas.find((c) => c.url === "/api/mercado/checkout")!.body).toEqual({ slug: "contas", carteira: "zaeon" });
    expect((screen.getByRole("link", { name: /explorer/i }) as HTMLAnchorElement).href).toContain("cluster=devnet");
    fireEvent.click(screen.getByRole("button", { name: "Abrir curso" }));
    expect(comprado).toHaveBeenCalled();
  });
  it("sem cotação (503) → a mensagem, nada pago", async () => {
    rotas["POST /api/mercado/checkout"] = { status: 503, body: { error: "A cotação do SOL está indisponível agora — tente de novo em instantes.", code: "sem_cotacao" } };
    render(<Checkout slug="contas" titulo="Contas" precoUsd={10} onComprado={() => {}} onFechar={() => {}} />);
    fireEvent.click(await screen.findByRole("button", { name: /Pagar com a carteira Zaeon/ }));
    expect(await screen.findByText(/cotação do SOL está indisponível/)).toBeTruthy();
    expect(chamadas.some((c) => c.url.endsWith("/pagar"))).toBe(false);
  });
  it("já comprado → oferece abrir o curso direto", async () => {
    rotas["GET /api/mercado/cursos/contas"] = { status: 200, body: { comprado: true, souAutor: false } };
    render(<Checkout slug="contas" titulo="Contas" precoUsd={10} onComprado={() => {}} onFechar={() => {}} />);
    expect(await screen.findByRole("button", { name: "Abrir curso" })).toBeTruthy();
  });
});

describe("revisão · a devnet demorou", () => {
  it("não achou ainda → guarda a assinatura e oferece 'Verificar de novo' (sem pagar de novo)", async () => {
    const conf = `POST /api/mercado/checkout/${"k".repeat(24)}/confirmar`;
    rotas[conf] = { status: 422, body: { code: "nao_encontrada", error: "Ainda não achei esse pagamento na devnet." } };
    render(<Checkout slug="contas" titulo="Contas" precoUsd={10} onComprado={() => {}} onFechar={() => {}} esperaMs={0} />);
    fireEvent.click(await screen.findByRole("button", { name: /Pagar com a carteira Zaeon/ }));
    const de_novo = await screen.findByRole("button", { name: "Verificar de novo" });
    const pagos = () => chamadas.filter((c) => c.url.endsWith("/pagar")).length;
    expect(pagos()).toBe(1);
    rotas[conf] = { status: 200, body: { status: "confirmada", explorer: "https://explorer.solana.com/tx/sss?cluster=devnet" } };
    fireEvent.click(de_novo);
    expect(await screen.findByText(/Pago na devnet/)).toBeTruthy();
    expect(pagos()).toBe(1);
    expect(chamadas.filter((c) => c.url.endsWith("/confirmar")).at(-1)!.body).toEqual({ assinatura: "s".repeat(88) });
  });
});

describe("outras carteiras do navegador (Wallet Standard)", () => {
  it("a Solflare na página → 'Pagar com a Solflare (devnet)': checkout externo com o endereço dela, assina, confirma", async () => {
    const END = "So1f1are1111111111111111111111111111111111";
    const assinar = vi.fn(async () => [{ signature: Uint8Array.from([7, 7, 7]) }]);
    const solflare = {
      name: "Solflare", chains: ["solana:devnet"], accounts: [],
      features: { "standard:connect": { connect: async () => ({ accounts: [{ address: END }] }) }, "solana:signAndSendTransaction": { signAndSendTransaction: assinar } },
    };
    const ouvir = (e: Event) => (e as CustomEvent).detail.register(solflare);
    window.addEventListener("wallet-standard:app-ready", ouvir);
    rotas["POST /api/mercado/checkout"] = { status: 201, body: { compraId: "k".repeat(24), usd: 10, sol: 0.125, lamports: "125000000", expiraEm: "x", mensagem: "2" } };
    render(<Checkout slug="contas" titulo="Contas" precoUsd={10} onComprado={() => {}} onFechar={() => {}} />);
    fireEvent.click(await screen.findByRole("button", { name: /Pagar com a Solflare \(devnet\)/ }));
    expect(await screen.findByText(/Pago na devnet/)).toBeTruthy();
    expect(chamadas.find((c) => c.url === "/api/mercado/checkout")!.body).toEqual({ slug: "contas", carteira: "externa", endereco: END });
    expect(assinar).toHaveBeenCalledTimes(1);
    expect(chamadas.filter((c) => c.url.endsWith("/confirmar")).at(-1)!.body).toEqual({ assinatura: "3MuY" });
    window.removeEventListener("wallet-standard:app-ready", ouvir);
  });
});

describe("item do catálogo pago + a forja na hora certa", () => {
  it("item: checkout {item}, paga, e SÓ depois da confirmação na devnet chama onPago (a vitrine forja a carta)", async () => {
    rotas["GET /api/mercado/compras"] = { status: 200, body: { itens: [], cursos: [] } };
    const onPago = vi.fn();
    render(<Checkout item="ps5-rev" titulo="Engenharia reversa do PS5" precoUsd={20} onComprado={() => {}} onPago={onPago} onFechar={() => {}} />);
    expect(await screen.findByText(/100% pra Zaeon/)).toBeTruthy();
    fireEvent.click(await screen.findByRole("button", { name: /Pagar com a carteira Zaeon/ }));
    await waitFor(() => expect(onPago).toHaveBeenCalledWith({ explorer: "https://explorer.solana.com/tx/sss?cluster=devnet" }));
    expect(chamadas.find((c) => c.url === "/api/mercado/checkout")!.body).toEqual({ item: "ps5-rev", carteira: "zaeon" });
    const ordem = chamadas.filter((c) => c.metodo === "POST").map((c) => c.url.split("/").pop());
    expect(ordem).toEqual(["checkout", "pagar", "confirmar"]);
  });
  it("a devnet ainda não confirmou → onPago NÃO é chamado (nada de forja antes da hora)", async () => {
    rotas["GET /api/mercado/compras"] = { status: 200, body: { itens: [], cursos: [] } };
    rotas[`POST /api/mercado/checkout/${"k".repeat(24)}/confirmar`] = { status: 422, body: { code: "nao_encontrada", error: "Ainda não achei." } };
    const onPago = vi.fn();
    render(<Checkout item="ps5-rev" titulo="PS5" precoUsd={20} onComprado={() => {}} onPago={onPago} onFechar={() => {}} esperaMs={0} />);
    fireEvent.click(await screen.findByRole("button", { name: /Pagar com a carteira Zaeon/ }));
    expect(await screen.findByRole("button", { name: "Verificar de novo" })).toBeTruthy();
    expect(onPago).not.toHaveBeenCalled();
  });
  it("item que a pessoa já comprou → oferece abrir, sem cobrar", async () => {
    rotas["GET /api/mercado/compras"] = { status: 200, body: { itens: ["ps5-rev"], cursos: [] } };
    render(<Checkout item="ps5-rev" titulo="PS5" precoUsd={20} onComprado={() => {}} onFechar={() => {}} />);
    expect(await screen.findByText(/já é seu/)).toBeTruthy();
  });
});

describe("curso do estudo revisado (estudo = slug)", () => {
  it("checkout {estudo}, o texto dos 90% pro autor, paga e confirma", async () => {
    rotas["GET /api/mercado/estudos/fisica-x7k2"] = { status: 200, body: { "prévia": { slug: "fisica-x7k2" }, acesso: "nao" } };
    const onPago = vi.fn();
    render(<Checkout estudo="fisica-x7k2" titulo="Física" precoUsd={9} onComprado={() => {}} onPago={onPago} onFechar={() => {}} />);
    expect(await screen.findByText(/90% vai pro autor/)).toBeTruthy();
    expect(screen.getByText(/Comprar curso/)).toBeTruthy();
    fireEvent.click(await screen.findByRole("button", { name: /Pagar com a carteira Zaeon/ }));
    await waitFor(() => expect(onPago).toHaveBeenCalled());
    expect(chamadas.find((c) => c.url === "/api/mercado/checkout")!.body).toEqual({ estudo: "fisica-x7k2", carteira: "zaeon" });
    expect(chamadas.some((c) => c.url.startsWith("/api/mercado/cursos/"))).toBe(false);
  });
  it("já comprou (ou é o dono) → oferece abrir o curso, sem cobrar", async () => {
    rotas["GET /api/mercado/estudos/fisica-x7k2"] = { status: 200, body: { "prévia": { slug: "fisica-x7k2" }, acesso: "comprou" } };
    const comprado = vi.fn();
    render(<Checkout estudo="fisica-x7k2" titulo="Física" precoUsd={9} onComprado={comprado} onFechar={() => {}} />);
    expect(await screen.findByText("Este curso já é seu.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Abrir curso" }));
    expect(comprado).toHaveBeenCalled();
  });
});
