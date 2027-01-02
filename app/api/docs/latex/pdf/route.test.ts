import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sessao = vi.hoisted(() => ({ userId: "ana" as string | null }));
vi.mock("@/lib/agent/transcript", () => ({ resolveUserId: async () => sessao.userId }));
import { POST } from "./route";

const DOC = "\\documentclass{article}\\begin{document}Oi\\end{document}";
const PDF = Buffer.from("%PDF-1.5\nfalso\n%%EOF\n");
const pedido = (corpo: unknown) => new Request("http://x/api/docs/latex/pdf", { method: "POST", body: JSON.stringify(corpo) });
let chamadas: { url: string; corpo: any }[] = [];
const servico = (corpo: unknown, status = 200) => vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => { chamadas.push({ url, corpo: JSON.parse(String(init.body)) }); return new Response(JSON.stringify(corpo), { status }); }));

beforeEach(() => { chamadas = []; sessao.userId = `u${Math.random()}`; vi.stubEnv("LATEX_URL", "http://latex-porta:8790"); });
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("POST /api/docs/latex/pdf", () => {
  it("sem sessão: 401 e o compilador nem é chamado", async () => {
    sessao.userId = null; servico({});
    expect((await POST(pedido({ tex: DOC }))).status).toBe(401); expect(chamadas).toHaveLength(0);
  });
  it("serviço desligado: 503 com a frase, sem chamar nada", async () => {
    vi.stubEnv("LATEX_URL", ""); servico({});
    const r = await POST(pedido({ tex: DOC })); expect(r.status).toBe(503); expect((await r.json()).erro).toContain("não compila LaTeX"); expect(chamadas).toHaveLength(0);
  });
  it("compilou: devolve o PDF como anexo, sem cache, com nome limpo; a bibliografia vai como referencias.bib", async () => {
    servico({ ok: true, pdf: PDF.toString("base64"), erros: [], avisos: [], faltou: [], estourou: null, grande: false, log: "", ms: 900 });
    const r = await POST(pedido({ tex: DOC, bib: "@book{a,title={T}}", nome: 'Relatório "final"\r\nX-Injetado: 1' }));
    expect(r.status).toBe(200); expect(r.headers.get("Content-Type")).toBe("application/pdf"); expect(r.headers.get("Cache-Control")).toBe("private, no-store");
    expect(r.headers.get("Content-Disposition")).toBe('attachment; filename="Relatorio-final-X-Injetado-1.pdf"'); expect(Buffer.from(await r.arrayBuffer()).equals(PDF)).toBe(true);
    expect(chamadas).toEqual([{ url: "http://latex-porta:8790/compilar", corpo: { tex: DOC, arquivos: [{ nome: "referencias.bib", texto: "@book{a,title={T}}" }], imagens: [] } }]);
  });
  it("não compilou: 422 com os motivos em frases e a linha", async () => {
    servico({ ok: false, pdf: null, erros: [{ arquivo: "documento.tex", linha: 3, texto: "Undefined control sequence", trecho: "\\x" }], avisos: [], faltou: [], estourou: null, grande: false, log: "! Undefined", ms: 90 });
    const r = await POST(pedido({ tex: DOC })); expect(r.status).toBe(422);
    expect((await r.json()).motivos).toEqual(["linha 3: Undefined control sequence (em: \\x)"]);
  });
  it("recusa antes de compilar: vazio, trecho solto, grande demais; e serviço ocupado vira 429", async () => {
    servico({ erro: "ocupado" }, 429);
    expect((await POST(pedido({}))).status).toBe(400); expect((await POST(pedido({ tex: "\\section{trecho}" }))).status).toBe(400); expect((await POST(pedido({ tex: DOC + "x".repeat(1_000_001) }))).status).toBe(413);
    expect(chamadas).toHaveLength(0);
    expect((await POST(pedido({ tex: DOC }))).status).toBe(429);
  });
  it("rajada da mesma pessoa: depois de 8 no minuto, 429 sem chamar o compilador", async () => {
    servico({ ok: false, pdf: null, erros: [], avisos: [], faltou: [], estourou: null, grande: false, log: "", ms: 1 });
    for (let i = 0; i < 8; i++) expect((await POST(pedido({ tex: DOC }))).status).toBe(422);
    expect((await POST(pedido({ tex: DOC }))).status).toBe(429); expect(chamadas).toHaveLength(8);
  });
});
