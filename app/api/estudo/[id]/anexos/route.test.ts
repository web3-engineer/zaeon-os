import { beforeEach, describe, expect, it, vi } from "vitest";
import { ARQ_ANEXO_RE, anexoDoConteudo, conteudoDoAnexo, extDoAnexo, nomeDoAnexo } from "@/lib/estudo/anexos";

const h = vi.hoisted(() => ({
  on: true, papel: "editor" as string | null, userId: "u".repeat(24),
  disco: new Map<string, Buffer>(), linhas: [] as any[], criados: [] as any[], apagarOk: true,
}));
vi.mock("@/lib/conselho/flag", () => ({ conselhoOn: () => h.on }));
vi.mock("@/lib/estudo/rota", () => {
  const J = (error: string, status: number) => new Response(JSON.stringify({ error }), { status });
  return {
    entrarNoEstudo: async () => ({ userId: h.userId }),
    naoExiste: () => J("Not found", 404), invalido: () => J("Inválido", 400), semPermissao: () => J("Sem permissão", 403),
    falhaEstudo: (m: string) => J(m, m === "sem_permissao" ? 403 : 404),
    // a mesma regra da rota real: sem Origin passa; com Origin, o host tem de bater
    mesmaOrigem: (req: Request) => { const o = req.headers.get("origin"); return !o || new URL(o).host === new URL(req.url).host; },
  };
});
vi.mock("@/lib/studio/storage", () => ({
  writeStudioFile: async (id: string, ext: string, b: Buffer) => { h.disco.set(`${id}.${ext}`, b); return ""; },
  readStudioFile: async (id: string, ext: string) => { const b = h.disco.get(`${id}.${ext}`); if (!b) throw new Error("ENOENT"); return b; },
  deleteStudioFile: async (id: string, ext: string) => { h.disco.delete(`${id}.${ext}`); },
}));
vi.mock("@/lib/estudo/server", () => ({
  prismaDb: async () => ({ estudoArquivo: { findFirst: async ({ where }: any) => h.linhas.find((l) => l.estudoId === where.estudoId && l.chave === where.chave) ?? null } }),
  papelNoEstudo: async () => (h.papel ? { papel: h.papel } : null),
  criarArquivo: async (_db: unknown, a: any) => { h.criados.push(a); h.linhas.push({ id: "arq1", ...a }); return { ok: true, id: "arq1", novo: true }; },
  apagarArquivo: async (_db: unknown, _e: string, _u: string, id: string) => { if (!h.apagarOk) return { ok: false, motivo: "sem_permissao" }; h.linhas = h.linhas.filter((l) => l.id !== id); return { ok: true }; },
}));

import { POST } from "./route";
import { DELETE, GET } from "./[arq]/route";

const E = "a".repeat(24);
const PDF = Buffer.concat([Buffer.from("%PDF-1.7\n"), Buffer.alloc(64, 1)]);
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32, 2)]);
const enviar = (bytes: Uint8Array, nome: string, noId: string | null = "l1", extra: Record<string, string> = {}) => {
  const f = new FormData(); f.append("file", new File([bytes as BlobPart], nome)); if (noId) f.append("noId", noId);
  return POST(new Request(`http://x/api/estudo/${E}/anexos`, { method: "POST", body: f, headers: extra }), { params: { id: E } });
};
const ctx = (arq: string) => ({ params: { id: E, arq } });

beforeEach(() => { h.on = true; h.papel = "editor"; h.disco.clear(); h.linhas = []; h.criados = []; h.apagarOk = true; });

describe("anexos · funções puras", () => {
  it("o tipo sai dos primeiros bytes: PDF e PNG passam; SVG, HTML e texto não", () => {
    expect(extDoAnexo(PDF)).toBe("pdf"); expect(extDoAnexo(PNG)).toBe("png");
    for (const ruim of ["<svg onload=alert(1)>", "<html><script>", "só texto"]) expect(extDoAnexo(Buffer.from(ruim))).toBeNull();
  });
  it("o nome perde caminho e colchetes; a linha do estudo é reconhecida de volta (imagem com !)", () => {
    expect(nomeDoAnexo("C:\\\\docs\\\\Minha [tese](v2).pdf", "pdf")).toBe("Minha tese v2 .pdf");
    expect(nomeDoAnexo("", "png")).toBe("anexo.png");
    const arq = `eanx_${"b".repeat(32)}.png`;
    expect(anexoDoConteudo(conteudoDoAnexo(E, arq, "foto.png"))).toEqual({ url: `/api/estudo/${E}/anexos/${arq}`, arq, nome: "foto.png", imagem: true });
    expect(anexoDoConteudo(`[x](/api/estudo/${E}/anexos/../../etc/passwd)`)).toBeNull();
    expect(anexoDoConteudo(`[x](https://fora.com/api/estudo/${E}/anexos/${arq})`)).toBeNull();
  });
});

describe("POST /api/estudo/[id]/anexos", () => {
  it("flag desligada = 404 e nada é gravado", async () => {
    h.on = false;
    expect((await enviar(PDF, "t.pdf")).status).toBe(404); expect(h.disco.size).toBe(0);
  });
  it("PDF de quem edita: grava no disco e cria o arquivo do estudo (origem voce, chave do anexo, uma linha apontando)", async () => {
    const r = await enviar(PDF, "Minha tese.pdf"); const d = await r.json();
    expect(r.status).toBe(201);
    const arq = d.url.split("/").pop();
    expect(arq).toMatch(ARQ_ANEXO_RE); expect(h.disco.get(arq)?.equals(PDF)).toBe(true);
    expect(h.criados[0]).toMatchObject({ estudoId: E, noId: "l1", nome: "Minha tese.pdf", tipo: "texto", origem: "voce", autorId: h.userId, chave: `anexo:${arq}`, conteudo: `[Minha tese.pdf](${d.url})\n` });
  });
  it("o tipo vem do conteúdo, não do nome: SVG chamado .png é recusado (415); PNG chamado .pdf vira .png", async () => {
    expect((await enviar(Buffer.from("<svg onload=alert(1)>"), "foto.png")).status).toBe(415);
    expect(h.disco.size).toBe(0);
    expect((await (await enviar(PNG, "disfarce.pdf")).json()).url).toMatch(/\.png$/);
  });
  it("leitor não sobe (403); quem não é do estudo recebe 404; outra origem é recusada; sem lição ou vazio = 400; grande demais = 413", async () => {
    h.papel = "leitor"; expect((await enviar(PDF, "t.pdf")).status).toBe(403);
    h.papel = null; expect((await enviar(PDF, "t.pdf")).status).toBe(404);
    h.papel = "editor";
    expect((await enviar(PDF, "t.pdf", "l1", { origin: "https://fora.com" })).status).toBe(403);
    expect((await enviar(PDF, "t.pdf", null)).status).toBe(400);
    expect((await enviar(new Uint8Array(0), "t.pdf")).status).toBe(400);
    expect((await enviar(Buffer.concat([PNG, Buffer.alloc(4 * 1024 * 1024)]), "f.png")).status).toBe(413);
    expect(h.disco.size).toBe(0);
  });
});

describe("GET/DELETE /api/estudo/[id]/anexos/[arq]", () => {
  const subir = async () => (await (await enviar(PDF, "t.pdf")).json()).url.split("/").pop() as string;
  it("quem é do estudo lê com o tipo certo e nosniff; quem não é, nome torto e flag desligada recebem 404", async () => {
    const arq = await subir();
    const r = await GET(new Request("http://x"), ctx(arq));
    expect(r.status).toBe(200); expect(r.headers.get("content-type")).toBe("application/pdf"); expect(r.headers.get("x-content-type-options")).toBe("nosniff"); expect(r.headers.get("cache-control")).toContain("private");
    expect(Buffer.from(await r.arrayBuffer()).equals(PDF)).toBe(true);
    expect((await GET(new Request("http://x"), ctx("../../etc/passwd"))).status).toBe(404);
    h.papel = null; expect((await GET(new Request("http://x"), ctx(arq))).status).toBe(404);
    h.papel = "leitor"; expect((await GET(new Request("http://x"), ctx(arq))).status).toBe(200);
    h.on = false; expect((await GET(new Request("http://x"), ctx(arq))).status).toBe(404);
  });
  it("sem o arquivo do estudo apontando (cartão apagado) o endereço para de responder, mesmo com os bytes no disco", async () => {
    const arq = await subir(); h.linhas = [];
    expect((await GET(new Request("http://x"), ctx(arq))).status).toBe(404);
  });
  it("apagar: tira o arquivo do estudo E os bytes; sem permissão não apaga nada", async () => {
    const arq = await subir();
    h.apagarOk = false;
    expect((await DELETE(new Request("http://x", { method: "DELETE" }), ctx(arq))).status).toBe(403); expect(h.disco.size).toBe(1);
    h.apagarOk = true;
    expect((await DELETE(new Request("http://x", { method: "DELETE" }), ctx(arq))).status).toBe(200);
    expect(h.disco.size).toBe(0); expect(h.linhas).toEqual([]);
  });
});
