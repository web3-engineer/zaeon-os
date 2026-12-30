/**
 * #998 (item 1) — abrir o PDF pelo caminho de verdade (o teste do #991 trocava `abrirAnexo` inteiro, e por isso não viu o
 * erro 500 de produção). Só o Mongo é de mentira. O segundo teste guarda a causa: empacotado pelo Next, o import dinâmico
 * de node:stream perde o `Readable` — o vitest não empacota, então só dá para conferir no código.
 */
import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ANX = "5".repeat(24), CANAL = "d".repeat(24), OUTRO = "e".repeat(24);
const st = vi.hoisted(() => ({ filtros: [] as any[], updates: [] as any[] }));
vi.mock("@/src/lib/db", () => ({ clientPromise: Promise.resolve({ db: () => ({ collection: (nome: string) => ({
  updateMany: async (f: any, u: any) => { st.updates.push([nome, f, u]); },
  find: (f: any) => { const r = { sort: () => r, toArray: async () => [{ n: 0, data: { buffer: new TextEncoder().encode("%PDF-1.4lixo"), position: 8 } }].filter((p) => nome === "mensagem_anexos.chunks" && p.n >= f.n.$gte && p.n <= f.n.$lte) }; return r; },
}) }) }) }));
vi.mock("mongodb", () => {
  class ObjectId { constructor(private v: string) {} toHexString() { return this.v; } }
  const arquivo = { _id: new ObjectId("5".repeat(24)), length: 8, metadata: { nome: "Física.pdf", paginas: 2 } };
  class GridFSBucket {
    find(f: any) { st.filtros.push(f); const r = { limit: () => r, toArray: async () => [arquivo] }; return r; }
  }
  return { ObjectId, GridFSBucket };
});
import { abrirAnexo, liberarAnexos } from "./anexosServidor";

describe("#998 · item 1: o PDF abre", () => {
  it("devolve o arquivo inteiro; vale na conversa em que subiu ou para onde foi encaminhado", async () => {
    const a = await abrirAnexo(ANX, CANAL);
    expect(a?.info).toMatchObject({ nome: "Física.pdf", bytes: 8, paginas: 2 });
    expect(await new Response(a!.corpo).text()).toBe("%PDF-1.4");
    expect(st.filtros.at(-1).$or).toEqual([{ "metadata.canalId": CANAL }, { "metadata.canais": CANAL }]);
  });
  it("nada de import dinâmico de módulo do Node aqui", () => {
    const fonte = readFileSync(join(process.cwd(), "lib/mensagens/anexosServidor.ts"), "utf8").replace(/\/\/.*$/gm, "");
    expect(fonte).not.toMatch(/import\(["']node:/);
  });
  it("encaminhar libera o mesmo arquivo na outra conversa, sem cópia", async () => {
    expect((await liberarAnexos([ANX], CANAL, OUTRO)).map((a) => a.id)).toEqual([ANX]);
    expect(st.updates[0][0]).toBe("mensagem_anexos.files");
    expect(st.updates[0][2]).toEqual({ $addToSet: { "metadata.canais": OUTRO } });
  });
});
