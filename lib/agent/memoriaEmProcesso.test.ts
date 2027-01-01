import { describe, expect, it } from "vitest";
import { createMongoMemory, type Drawer } from "./memory";
import { colecaoEmProcesso } from "./memoriaEmProcesso";

/** vetor de mentira: cada palavra-chave acende uma dimensão, então textos do mesmo assunto ficam próximos */
const TEMAS = ["fotossintese", "clorofila", "guerra", "revolucao", "python", "codigo"];
const embed = async (textos: string[]) => textos.map((t) => { const n = t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); return TEMAS.map((k) => (n.includes(k) ? 1 : 0.01)); });
const gaveta = (userId: string, text: string, extra: Partial<Drawer> = {}): Drawer => ({ userId, wing: { kind: "usuario", label: "estudos" }, room: "geral", kind: "nota", text, ...extra });

describe("memória em processo (segundo armazenamento da L3)", () => {
  it("grava e lembra pelo assunto, com a mesma API da memória do Atlas", async () => {
    const col = colecaoEmProcesso(), mem = createMongoMemory({ drawers: col, embed });
    await mem.write([gaveta("u1", "A fotossíntese acontece nos cloroplastos, com a clorofila captando a luz."), gaveta("u1", "A Revolução Francesa começou em 1789, antes das guerras napoleônicas."), gaveta("u1", "Em Python, o código de uma função começa com def e termina no recuo.")]);
    expect(col.tamanho()).toBe(3);
    const r = await mem.search("como funciona a fotossíntese e a clorofila", { userId: "u1" }, 2);
    expect(r[0].text).toContain("cloroplastos"); expect(r[0].wing).toEqual({ kind: "usuario", label: "estudos" }); expect(r[0].id).toBeTruthy();
  });

  it("nunca cruza donos, e respeita a sala pedida", async () => {
    const mem = createMongoMemory({ drawers: colecaoEmProcesso(), embed });
    await mem.write([gaveta("u1", "Nota do primeiro dono sobre fotossíntese e clorofila nas folhas."), gaveta("u2", "Nota do segundo dono sobre fotossíntese e clorofila nas algas."), gaveta("u1", "Perfil: estuda biologia e gosta de exemplos com fotossíntese.", { room: "perfil" })]);
    const doU2 = await mem.search("fotossíntese clorofila", { userId: "u2" }, 5);
    expect(doU2.map((h) => h.userId)).toEqual(["u2"]);
    expect((await mem.search("fotossíntese", { userId: "u1", room: "perfil" }, 5)).map((h) => h.room)).toEqual(["perfil"]);
    expect(await mem.search("fotossíntese", { userId: "" }, 5)).toEqual([]);
  });

  it("lembrar marca o acesso; a busca por texto acha pelo termo mesmo com vetor distante", async () => {
    const col = colecaoEmProcesso(), mem = createMongoMemory({ drawers: col, embed });
    await mem.write([gaveta("u1", "O orientador pediu a entrega do capítulo de metodologia até sexta.")]);
    const r = await mem.search("quando é a entrega da metodologia", { userId: "u1" }, 3);
    expect(r).toHaveLength(1);
    await new Promise((ok) => setTimeout(ok, 5));
    const achados = await col.aggregate([{ $search: { text: { query: "metodologia", path: ["text"] } } }, { $match: { userId: "u1", invalidatedAt: null } }, { $limit: 3 }]);
    expect(achados[0].accessCount).toBe(1); expect(achados[0].lastAccessedAt).toBeTruthy();
  });

  it("aposentada não volta; cheio, saem primeiro as aposentadas e as mais antigas; busca desconhecida é erro", async () => {
    const col = colecaoEmProcesso({ max: 2 });
    await col.insertMany([{ userId: "u", text: "antiga sobre guerra", at: "2026-01-01", invalidatedAt: null }, { userId: "u", text: "aposentada sobre guerra", at: "2026-06-01", invalidatedAt: "2026-06-02" }]);
    const busca = () => col.aggregate([{ $search: { text: { query: "guerra", path: ["text"] } } }, { $match: { userId: "u", invalidatedAt: null } }, { $limit: 5 }]);
    expect((await busca()).map((h) => h.text)).toEqual(["antiga sobre guerra"]);
    await col.insertMany([{ userId: "u", text: "nova sobre guerra", at: "2026-12-01", invalidatedAt: null }]);
    expect(col.tamanho()).toBe(2); expect((await busca()).map((h) => h.text).sort()).toEqual(["antiga sobre guerra", "nova sobre guerra"]);
    await col.insertMany([{ userId: "u", text: "novíssima sobre guerra", at: "2026-12-31", invalidatedAt: null }]);
    expect((await busca()).map((h) => h.text).sort()).toEqual(["nova sobre guerra", "novíssima sobre guerra"]);
    await expect(col.aggregate([{ $rankFusion: {} }])).rejects.toThrow(/não suportada/);
  });
});
