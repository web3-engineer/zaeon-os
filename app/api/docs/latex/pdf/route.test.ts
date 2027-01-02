import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sessao = vi.hoisted(() => ({ userId: "ana" as string | null, quebra: false }));
vi.mock("@/lib/agent/transcript", () => ({ resolveUserId: async () => { if (sessao.quebra) throw new Error("banco fora"); return sessao.userId; } }));
import { POST } from "./route";

const DOC = "\\documentclass{article}\\begin{document}Oi\\end{document}";
const PDF = Buffer.from("%PDF-1.5\nfalso\n%%EOF\n");
const pedido = (corpo: unknown) => new Request("http://x/api/docs/latex/pdf", { method: "POST", body: JSON.stringify(corpo) });
let chamadas: { url: string; corpo: any }[] = [];
const servico = (corpo: unknown, status = 200) => vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => { chamadas.push({ url, corpo: JSON.parse(String(init.body)) }); return new Response(JSON.stringify(corpo), { status }); }));

beforeEach(() => { chamadas = []; sessao.quebra = false; sessao.userId = `u${Math.random()}`; vi.stubEnv("LATEX_URL", "http://latex-porta:8790"); });
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("POST /api/docs/latex/pdf", () => {
  it("sem sessão: 401 e o compilador nem é chamado", async () => {
    sessao.userId = null; servico({});
    expect((await POST(pedido({ tex: DOC }))).status).toBe(401); expect(chamadas).toHaveLength(0);
  });
  it("pedido de outro endereço: 403 antes de olhar a sessão ou o corpo; do próprio site passa", async () => {
    servico({ ok: false, pdf: null, erros: [], avisos: [], faltou: [], estourou: null, grande: false, log: "", ms: 1 });
    const de = (origem: string) => new Request("http://x/api/docs/latex/pdf", { method: "POST", body: JSON.stringify({ tex: DOC }), headers: { origin: origem, host: "zaeon.exemplo", "content-type": "text/plain" } });
    expect((await POST(de("https://outro.zaeon.exemplo"))).status).toBe(403); expect(chamadas).toHaveLength(0);
    expect((await POST(de("https://zaeon.exemplo"))).status).toBe(422);
  });
  it("banco fora do ar não vira 'faça login': 503, e o compilador não é chamado", async () => {
    sessao.quebra = true; servico({}); const espia = vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await POST(pedido({ tex: DOC })); espia.mockRestore();
    expect(r.status).toBe(503); expect((await r.json()).erro).toContain("sessão"); expect(chamadas).toHaveLength(0);
  });
  it("corpo gigante: 413 sem interpretar o JSON, pelo tamanho declarado ou pelo que chegou de fato", async () => {
    servico({});
    const declarado = new Request("http://x/api/docs/latex/pdf", { method: "POST", body: "{}", headers: { "content-length": "50000000" } });
    expect((await POST(declarado)).status).toBe(413);
    const deFato = new Request("http://x/api/docs/latex/pdf", { method: "POST", body: JSON.stringify({ tex: DOC, lixo: "x".repeat(9_100_000) }) });
    expect((await POST(deFato)).status).toBe(413); expect(chamadas).toHaveLength(0);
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
