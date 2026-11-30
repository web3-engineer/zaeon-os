import { describe, it, expect, beforeEach, vi } from "vitest";
import { criarPedido, apoiar, assumir, soltarVencidos, LIMITE_DIA, type DbPedidos } from "./server";

const ANA = "a".repeat(24), BIA = "b".repeat(24), CAU = "c".repeat(24);
let linhas: any[];
let updates: number;

/** um pedidoEstudo de mentira com as consultas que lib/pedidos/server usa */
const fake = (): DbPedidos => ({
  pedidoEstudo: {
    findFirst: async ({ where }: any) => linhas.find((l) => (where.chave === undefined || l.chave === where.chave) && (where.status === undefined || l.status === where.status)) ?? null,
    findUnique: async ({ where }: any) => linhas.find((l) => l.slug === where.slug) ?? null,
    count: async ({ where }: any) => linhas.filter((l) => l.autorId === where.autorId && l.criadoEm >= where.criadoEm.gte).length,
    create: async ({ data }: any) => { const r = { id: `p${linhas.length}`, apoiadores: [], status: "aberto", ...data, criadoEm: data.criadoEm ?? new Date() }; linhas.push(r); return r; },
    updateMany: async ({ where, data }: any) => {
      const l = linhas.find((x) => x.id === where.id && (where.status === undefined || x.status === where.status) && !(where.NOT?.apoiadores?.has && x.apoiadores.includes(where.NOT.apoiadores.has)));
      if (!l) return { count: 0 };
      updates++;
      l.apoiadores = [...l.apoiadores, data.apoiadores.push];
      return { count: 1 };
    },
    update: async ({ where, data }: any) => {
      updates++;
      const l = linhas.find((x) => x.id === where.id);
      if (data.apoiadores?.push) l.apoiadores = [...l.apoiadores, data.apoiadores.push];
      return l;
    },
  },
}) as unknown as DbPedidos;

beforeEach(() => { linhas = []; updates = 0; });
const agora = new Date("2026-11-28T12:00:00Z");

describe("criarPedido", () => {
  it("primeiro pedido → criado, aberto, sem apoiadores, origem chat quando vem de um canal", async () => {
    const r = await criarPedido(fake(), { userId: ANA, canalId: "d".repeat(24), entrada: { titulo: "Solana básico" }, agora });
    expect(r.ok && r.resultado).toBe("criado");
    expect(linhas[0]).toMatchObject({ autorId: ANA, chave: "solana basico", status: "aberto", apoiadores: [], origem: "chat", cursoId: null });
  });

  it("outra pessoa pede o mesmo (escrito diferente) → vira apoio no aberto, sem pedido novo", async () => {
    await criarPedido(fake(), { userId: ANA, entrada: { titulo: "Solana básico" }, agora });
    const r = await criarPedido(fake(), { userId: BIA, entrada: { titulo: "solana  BÁSICO!" }, agora });
    expect(r.ok && r.resultado).toBe("juntou");
    expect(linhas).toHaveLength(1);
    expect(linhas[0].apoiadores).toEqual([BIA]);
  });

  it("quem pediu pede de novo → ja_era_seu, sem escrever", async () => {
    await criarPedido(fake(), { userId: ANA, entrada: { titulo: "Solana básico" }, agora });
    const r = await criarPedido(fake(), { userId: ANA, entrada: { titulo: "Solana Básico" }, agora });
    expect(r.ok && r.resultado).toBe("ja_era_seu");
    expect(updates).toBe(0);
  });

  it("6º pedido em 24 h → limite, nada gravado; 25 h depois pode", async () => {
    for (let i = 0; i < LIMITE_DIA; i++) await criarPedido(fake(), { userId: ANA, entrada: { titulo: `tema numero ${i}` }, agora });
    const r = await criarPedido(fake(), { userId: ANA, entrada: { titulo: "mais um tema" }, agora });
    expect(r).toEqual({ ok: false, code: "limite", erro: "Você já fez 5 pedidos hoje. Amanhã dá pra pedir mais." });
    expect(linhas).toHaveLength(5);
    const depois = new Date(agora.getTime() + 25 * 3600_000);
    const r2 = await criarPedido(fake(), { userId: ANA, entrada: { titulo: "mais um tema" }, agora: depois });
    expect(r2.ok).toBe(true);
  });

  it("entrar como apoio não conta no limite", async () => {
    await criarPedido(fake(), { userId: BIA, entrada: { titulo: "tema da bia" }, agora });
    for (let i = 0; i < LIMITE_DIA; i++) await criarPedido(fake(), { userId: ANA, entrada: { titulo: `tema numero ${i}` }, agora });
    const r = await criarPedido(fake(), { userId: ANA, entrada: { titulo: "Tema da Bia" }, agora });
    expect(r.ok && r.resultado).toBe("juntou");
  });

  it("título inválido → invalido", async () => {
    const r = await criarPedido(fake(), { userId: ANA, entrada: { titulo: "x" }, agora });
    expect(r).toEqual({ ok: false, code: "invalido", erro: "Diga em poucas palavras o tema do estudo." });
  });

  it("slug repetido ganha sufixo; tema que casa com uma trilha leva o cursoId", async () => {
    linhas.push({ id: "x", slug: "solana-basico", chave: "outra coisa", status: "publicado", autorId: CAU, apoiadores: [], criadoEm: agora });
    const quests = [{ cursoId: "solana-basico", titulo: "Solana Blockchain Basics", termos: ["solana", "blockchain"] }];
    const r = await criarPedido(fake(), { userId: ANA, entrada: { titulo: "Solana básico", tags: ["blockchain"] }, quests, agora });
    expect(r.ok && r.pedido.slug).toMatch(/^solana-basico-[a-z0-9]{5}$/);
    expect(r.ok && r.pedido.cursoId).toBe("solana-basico");
  });
});

describe("apoiar", () => {
  beforeEach(async () => { await criarPedido(fake(), { userId: ANA, entrada: { titulo: "Solana básico" }, agora }); updates = 0; });
  const slug = () => linhas[0].slug;

  it("quem pediu → já está apoiando, sem escrever", async () => {
    expect(await apoiar(fake(), slug(), ANA)).toEqual({ ok: true, apoios: 1, apoiando: true });
    expect(updates).toBe(0);
  });
  it("outra pessoa → +1; de novo → mesmo número", async () => {
    expect(await apoiar(fake(), slug(), BIA)).toEqual({ ok: true, apoios: 2, apoiando: true });
    expect(await apoiar(fake(), slug(), BIA)).toEqual({ ok: true, apoios: 2, apoiando: true });
    expect(updates).toBe(1);
  });
  it("pedido fechado → fechado; inexistente → nao_existe", async () => {
    linhas[0].status = "publicado";
    expect(await apoiar(fake(), slug(), BIA)).toEqual({ ok: false, code: "fechado" });
    expect(await apoiar(fake(), "nada", BIA)).toEqual({ ok: false, code: "nao_existe" });
  });
});

describe("corrida (duas abas apoiando ao mesmo tempo)", () => {
  it("a leitura viu 'ainda não apoia', mas o banco já tem o apoio → não conta duas vezes", async () => {
    await criarPedido(fake(), { userId: ANA, entrada: { titulo: "Solana básico" }, agora });
    const db = fake();
    const velha = { ...linhas[0], apoiadores: [] };          // o que a 2ª aba leu
    linhas[0].apoiadores = [BIA];                            // a 1ª aba já gravou
    const real = (db as any).pedidoEstudo.findUnique;
    let primeira = true;
    (db as any).pedidoEstudo.findUnique = async (a: any) => (primeira ? ((primeira = false), velha) : real(a));
    const r = await apoiar(db, linhas[0].slug, BIA);
    expect(r).toEqual({ ok: true, apoios: 2, apoiando: true });
    expect(linhas[0].apoiadores).toEqual([BIA]);
  });
});

describe("revisão #889", () => {
  it("apoiar: o pedido fechou entre a leitura e a escrita → fechado (não 'apoiando')", async () => {
    await criarPedido(fake(), { userId: ANA, entrada: { titulo: "Solana básico" }, agora });
    const db = fake();
    const aberto = { ...linhas[0] };
    linhas[0].status = "publicado";                       // fechou depois da leitura
    const real = (db as any).pedidoEstudo.findUnique;
    let primeira = true;
    (db as any).pedidoEstudo.findUnique = async (a: any) => (primeira ? ((primeira = false), aberto) : real(a));
    expect(await apoiar(db, linhas[0].slug, BIA)).toEqual({ ok: false, code: "fechado" });
  });
  it("criar: o igual fechou entre a leitura e a escrita → vira pedido NOVO (não 'juntou' sem gravar)", async () => {
    await criarPedido(fake(), { userId: ANA, entrada: { titulo: "Solana básico" }, agora });
    const db = fake();
    const aberto = { ...linhas[0] };
    linhas[0].status = "publicado";
    (db as any).pedidoEstudo.findFirst = async () => aberto;
    const r = await criarPedido(db, { userId: BIA, entrada: { titulo: "Solana básico" }, agora });
    expect(r.ok && r.resultado).toBe("criado");
    expect(linhas).toHaveLength(2);
  });
  it("slug já gravado por outra criação ao mesmo tempo (P2002) → tenta de novo com sufixo", async () => {
    const db = fake();
    const real = (db as any).pedidoEstudo.create;
    let vez = 0;
    (db as any).pedidoEstudo.create = async (a: any) => {
      if (vez++ === 0) throw Object.assign(new Error("Unique constraint failed"), { code: "P2002" });
      return real(a);
    };
    const r = await criarPedido(db, { userId: ANA, entrada: { titulo: "Solana básico" }, agora });
    expect(r.ok && r.pedido.slug).toMatch(/^solana-basico-[a-z0-9]{5}$/);
  });
});

describe("assumir / soltarVencidos (P4)", () => {
  const fakeA = () => {
    const d = fake() as any;
    d.pedidoEstudo.updateMany = async ({ where, data }: any) => {
      let n = 0;
      for (const l of linhas) {
        const casa = (where.id === undefined || l.id === where.id) && (where.status === undefined || l.status === where.status)
          && (!where.assumidoAte?.lt || (l.assumidoAte && l.assumidoAte < where.assumidoAte.lt));
        if (casa) { Object.assign(l, data); n++; }
      }
      return { count: n };
    };
    return d;
  };
  const sim = async () => true, nao = async () => false;
  beforeEach(async () => {
    linhas.push({ id: "pa", slug: "solana-zero", chave: "solana zero", autorId: ANA, status: "aberto", cursoId: "solana-basico", apoiadores: [], criadoEm: agora });
    linhas.push({ id: "pb", slug: "sem-trilha", chave: "sem trilha", autorId: ANA, status: "aberto", cursoId: null, apoiadores: [], criadoEm: agora });
  });
  it("elegível → assumido por 14 dias", async () => {
    const r = await assumir(fakeA(), "solana-zero", BIA, sim, agora);
    expect(r).toEqual({ ok: true, assumidoAte: new Date(agora.getTime() + 14 * 86_400_000) });
    expect(linhas.find((l) => l.id === "pa")).toMatchObject({ status: "assumido", responsavelId: BIA });
  });
  it("não elegível → nao_elegivel; pedido sem trilha → sem_trilha; inexistente → nao_existe", async () => {
    expect(await assumir(fakeA(), "solana-zero", BIA, nao, agora)).toEqual({ ok: false, code: "nao_elegivel" });
    expect(await assumir(fakeA(), "sem-trilha", BIA, sim, agora)).toEqual({ ok: false, code: "sem_trilha" });
    expect(await assumir(fakeA(), "nada", BIA, sim, agora)).toEqual({ ok: false, code: "nao_existe" });
  });
  it("dois ao mesmo tempo → um assume, o outro recebe ja_assumido", async () => {
    const [a, b] = await Promise.all([assumir(fakeA(), "solana-zero", BIA, sim, agora), assumir(fakeA(), "solana-zero", CAU, sim, agora)]);
    expect([a.ok, b.ok].sort()).toEqual([false, true]);
    expect([a, b].find((r) => !r.ok)).toEqual({ ok: false, code: "ja_assumido" });
  });
  it("prazo vencido → volta a aberto", async () => {
    await assumir(fakeA(), "solana-zero", BIA, sim, agora);
    await soltarVencidos(fakeA(), new Date(agora.getTime() + 15 * 86_400_000));
    expect(linhas.find((l) => l.id === "pa")).toMatchObject({ status: "aberto", responsavelId: null, assumidoAte: null });
  });
});
