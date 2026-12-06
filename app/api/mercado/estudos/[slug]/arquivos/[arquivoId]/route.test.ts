/** Estudo revisado vira curso · GET /api/mercado/estudos/[slug]/arquivos/[arquivoId]: o arquivo COPIADO, só pra quem tem acesso. */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const m = vi.hoisted(() => ({ uid: "a".repeat(24) as string | null, arq: vi.fn(), ler: vi.fn() }));
vi.mock("@/lib/studio/auth", () => ({ studioUid: async () => m.uid }));
vi.mock("@/src/lib/ratelimit", () => ({ guard: async () => ({ ok: true }) }));
vi.mock("@/src/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/mercado/cursoEstudo", () => ({ arquivoDoCurso: (...a: unknown[]) => m.arq(...a) }));
vi.mock("@/lib/studio/storage", () => ({ readStudioFile: (...a: unknown[]) => m.ler(...a), sanitizeId: (s: string) => String(s).replace(/[^a-zA-Z0-9_-]/g, "") }));

import { GET } from "./route";

const CID = "c".repeat(24), AID = "1".repeat(24);
const ctx = { params: { slug: "fisica-x7k2", arquivoId: AID } };
const req = (qs = "") => new Request(`http://x/api/mercado/estudos/fisica-x7k2/arquivos/${AID}${qs}`);
const ligar = () => { for (const k of ["MARKETPLACE_DEVNET", "QUEST_PROVA", "PUBLICAR_VERIFICADO", "MENSAGENS", "ESTUDO_ARTEFATO", "ESTUDO_CURSO"]) vi.stubEnv(k, "1"); };
const studio = (o: Record<string, unknown> = {}, arquivo: Record<string, unknown> = { storageRef: "html", mime: "text/html" }) => ({
  cursoId: CID,
  arquivo: { id: AID, cursoId: CID, versao: 2, noId: "l1", nome: "d", tipo: "diagrama", lang: null, conteudo: "", ref: { kind: "diagram" }, ordem: 0,
    meta: { tipo: "studio", kind: "diagram", titulo: "Suturas", status: "done", temArquivo: true, meta: { a: 1 }, arquivo, ...o } },
});
const texto = () => ({ cursoId: CID, arquivo: { id: AID, cursoId: CID, versao: 2, noId: "l1", nome: "a.md", tipo: "texto", lang: null, conteudo: "# Oi", ref: null, meta: null, ordem: 0 } });

beforeEach(() => { m.uid = "a".repeat(24); m.arq.mockReset(); m.ler.mockReset(); ligar(); });
afterEach(() => vi.unstubAllEnvs());

describe("GET /api/mercado/estudos/[slug]/arquivos/[arquivoId]", () => {
  it("flag desligada → 404 sem ler nada", async () => {
    vi.stubEnv("ESTUDO_CURSO", "0");
    expect((await GET(req(), ctx)).status).toBe(404);
    expect(m.arq).not.toHaveBeenCalled();
  });
  it("quem não comprou (ou anônimo) → 404, nunca o conteúdo", async () => {
    m.arq.mockResolvedValue(null);
    for (const qs of ["", "?arquivo=1", "?beat=b1"]) {
      const r = await GET(req(qs), ctx);
      expect(r.status).toBe(404);
      expect(await r.text()).not.toContain("Oi");
    }
    expect(m.arq.mock.calls[0].slice(1)).toEqual(["a".repeat(24), "fisica-x7k2", AID]);
    m.uid = null;
    expect((await GET(req(), ctx)).status).toBe(404);
    expect(m.ler).not.toHaveBeenCalled();
  });
  it("texto/pesquisa → { tipo: texto, conteudo }; binário/beat num texto → 404", async () => {
    m.arq.mockResolvedValue(texto());
    expect(await (await GET(req(), ctx)).json()).toEqual({ tipo: "texto", conteudo: "# Oi" });
    expect((await GET(req("?arquivo=1"), ctx)).status).toBe(404);
    expect((await GET(req("?beat=b1"), ctx)).status).toBe(404);
  });
  it("Studio → o JSON de leitura, SEM o meta.arquivo interno", async () => {
    m.arq.mockResolvedValue(studio());
    const r = await GET(req(), ctx);
    const t = await r.text();
    expect(JSON.parse(t)).toEqual({ tipo: "studio", kind: "diagram", titulo: "Suturas", status: "done", temArquivo: true, meta: { a: 1 } });
    expect(t).not.toContain("storageRef");
  });
  it("binário pelo id do CURSO (não o do dono) com CSP sandbox; HTML com a CSP do diagrama", async () => {
    m.arq.mockResolvedValue(studio());
    m.ler.mockResolvedValue(Buffer.from("<html></html>"));
    const r = await GET(req("?arquivo=1"), ctx);
    expect(r.status).toBe(200);
    expect(m.ler).toHaveBeenCalledWith(`curso-${CID}-${AID}`, "html");
    expect(r.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    expect(r.headers.get("Content-Security-Policy")).toMatch(/^sandbox allow-scripts/);
    expect(r.headers.get("X-Content-Type-Options")).toBe("nosniff");
    m.arq.mockResolvedValue(studio({ kind: "image" }, { storageRef: "png", mime: "image/png" }));
    const img = await GET(req("?arquivo=1"), ctx);
    expect(img.headers.get("Content-Type")).toBe("image/png");
    expect(img.headers.get("Content-Security-Policy")).toMatch(/^sandbox;/);
    m.arq.mockResolvedValue(studio({ temArquivo: false }, { storageRef: null, mime: null }));
    expect((await GET(req("?arquivo=1"), ctx)).status).toBe(404);
    m.arq.mockResolvedValue(studio());
    m.ler.mockRejectedValue(new Error("sumiu"));
    expect((await GET(req("?arquivo=1"), ctx)).status).toBe(404);
  });
  it("?beat= → a narração copiada do beat (só aula, só mp3/wav do meta)", async () => {
    const aula = studio({ kind: "aula", meta: { tempos: { b1: { audio: "mp3" }, b2: { audio: "exe" } } } }, { storageRef: null, mime: null });
    m.arq.mockResolvedValue(aula);
    m.ler.mockResolvedValue(Buffer.from("ID3"));
    const r = await GET(req("?beat=b1"), ctx);
    expect(r.status).toBe(200);
    expect(r.headers.get("Content-Type")).toBe("audio/mpeg");
    expect(r.headers.get("Content-Security-Policy")).toMatch(/^sandbox;/);
    expect(m.ler).toHaveBeenCalledWith(`curso-${CID}-${AID}-b1`, "mp3");
    expect((await GET(req("?beat=b2"), ctx)).status).toBe(404);
    expect((await GET(req("?beat=nada"), ctx)).status).toBe(404);
    m.arq.mockResolvedValue(studio({ meta: { tempos: { b1: { audio: "mp3" } } } }));
    expect((await GET(req("?beat=b1"), ctx)).status).toBe(404); // não é aula
  });
  it("banco fora do ar → 503", async () => {
    m.arq.mockRejectedValue(new Error("fora"));
    expect((await GET(req(), ctx)).status).toBe(503);
  });
});
