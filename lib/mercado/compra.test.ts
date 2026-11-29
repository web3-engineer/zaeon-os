/** Marketplace na devnet · checkout (cotação travada 10 min), pagar com a carteira Zaeon, confirmar pela rede. */
import { describe, it, expect, beforeEach, vi } from "vitest";
import { abrirCheckout, pagarComZaeon, confirmarCompra, comprou, type DbCompra } from "./compra";
import { deBase58, base58, novaChave } from "@/lib/solana/devnetTx";
import { txDe } from "./verificar.test";

const U = "a".repeat(24), AUTOR = "b".repeat(24), C = "c".repeat(24);
const PAG = "Pag1111111111111111111111111111111111111111", AUT = novaChave().endereco, TES = novaChave().endereco;
const EXT = "86xCnPeV69n6t3DnyGvkKobf9FdN2H9oiVDdaMpo2MMY";
const agora = new Date("2026-11-28T12:00:00Z");
let st: any;
const casa = (r: any, w: any) => Object.entries(w).every(([k, v]: any) => {
  if (v && typeof v === "object" && !(v instanceof Date)) {
    if ("in" in v) return v.in.includes(r[k]);
    if ("not" in v) return r[k] !== v.not;
    if ("gt" in v) return r[k] > v.gt;
  }
  return r[k] === v;
});
const db = (): DbCompra => ({
  cursoAutor: { findUnique: async ({ where }) => st.cursos.find((c: any) => c.slug === where.slug) ?? null },
  compra: {
    findFirst: async ({ where }) => st.compras.find((c: any) => casa(c, where)) ?? null,
    count: async ({ where }) => st.compras.filter((c: any) => casa(c, where)).length,
    create: async ({ data }) => { const r = { id: `k${st.compras.length}`, assinatura: null, ...data } as any; st.compras.push(r); return r; },
    updateMany: async ({ where, data }) => { const rs = st.compras.filter((c: any) => casa(c, where)); rs.forEach((r: any) => Object.assign(r, data)); return { count: rs.length }; },
  },
});
const deps = (over: any = {}) => ({
  cotar: async () => ({ solUsd: 80 }),
  carteiraDe: async (uid: string) => ({ endereco: uid === AUTOR ? AUT : PAG }),
  tesouro: TES,
  blockhash: async () => base58(new Uint8Array(32).fill(7)),
  ...over,
});

beforeEach(() => {
  st = { cursos: [{ id: C, slug: "contas-na-solana", autorId: AUTOR, precoUsd: 10, status: "publicado", titulo: "Contas na Solana" }], compras: [] };
});

describe("abrirCheckout", () => {
  it("US$ 10 a 80 → 0,125 SOL, 90/10, expira em 10 min", async () => {
    const r: any = await abrirCheckout(db(), { userId: U, slug: "contas-na-solana", carteira: "zaeon", agora }, deps());
    expect(r).toMatchObject({ ok: true, usd: 10, sol: 0.125, lamports: "125000000", expiraEm: "2026-11-28T12:10:00.000Z" });
    expect(st.compras[0]).toMatchObject({ status: "pendente", pagador: PAG, autorEndereco: AUT, tesouro: TES, lamportsAutor: 112_500_000n, lamportsZaeon: 12_500_000n, solUsd: 80 });
    expect(r.mensagem).toBeUndefined();
  });
  it("sem cotação → sem_cotacao (nunca um preço inventado)", async () => {
    expect(await abrirCheckout(db(), { userId: U, slug: "contas-na-solana", carteira: "zaeon", agora }, deps({ cotar: async () => null }))).toEqual({ ok: false, code: "sem_cotacao" });
    expect(st.compras).toHaveLength(0);
  });
  it("o autor não compra o próprio; curso inexistente/rascunho → nao_existe; já comprado → ja_comprado", async () => {
    expect(await abrirCheckout(db(), { userId: AUTOR, slug: "contas-na-solana", carteira: "zaeon", agora }, deps())).toEqual({ ok: false, code: "proprio" });
    expect(await abrirCheckout(db(), { userId: U, slug: "nada", carteira: "zaeon", agora }, deps())).toEqual({ ok: false, code: "nao_existe" });
    st.compras.push({ id: "k9", userId: U, cursoAutorId: C, status: "confirmada" });
    expect(await abrirCheckout(db(), { userId: U, slug: "contas-na-solana", carteira: "zaeon", agora }, deps())).toEqual({ ok: false, code: "ja_comprado" });
  });
  it("Phantom: endereço inválido recusado; válido → a mensagem pra assinar, com a carteira dela pagando", async () => {
    expect(await abrirCheckout(db(), { userId: U, slug: "contas-na-solana", carteira: "externa", enderecoExterno: "x", agora }, deps())).toEqual({ ok: false, code: "endereco_invalido" });
    const r: any = await abrirCheckout(db(), { userId: U, slug: "contas-na-solana", carteira: "externa", enderecoExterno: EXT, agora }, deps());
    const msg = deBase58(r.mensagem);
    expect(base58(msg.slice(4, 36))).toBe(EXT);
    expect(st.compras[0].pagador).toBe(EXT);
  });
  it("reabrir o checkout aberto do mesmo jeito reaproveita (não cria outro)", async () => {
    const a: any = await abrirCheckout(db(), { userId: U, slug: "contas-na-solana", carteira: "zaeon", agora }, deps());
    const b: any = await abrirCheckout(db(), { userId: U, slug: "contas-na-solana", carteira: "zaeon", agora: new Date(agora.getTime() + 60_000) }, deps({ cotar: async () => ({ solUsd: 100 }) }));
    expect(b.compraId).toBe(a.compraId);
    expect(b.lamports).toBe("125000000");
    expect(st.compras).toHaveLength(1);
  });
});

describe("pagarComZaeon + confirmarCompra", () => {
  const abrir = async () => (await abrirCheckout(db(), { userId: U, slug: "contas-na-solana", carteira: "zaeon", agora }, deps()) as any).compraId as string;
  it("a carteira Zaeon assina 90/10 + memo; a rede confere → confirmada e o curso é dele", async () => {
    const id = await abrir();
    const enviar = vi.fn(async () => "sig1");
    expect(await pagarComZaeon(db(), { userId: U, compraId: id }, { semente: async () => new Uint8Array(32), enviar })).toEqual({ ok: true, assinatura: "sig1" });
    expect((enviar.mock.calls[0] as any)[1]).toEqual([
      { transferir: { para: AUT, lamports: 112_500_000n } }, { transferir: { para: TES, lamports: 12_500_000n } }, { memo: `zaeon:compra:${id}` },
    ]);
    const r = await confirmarCompra(db(), { userId: U, compraId: id, assinatura: "sig1", agora }, { buscar: async () => txDe({ memo: `zaeon:compra:${id}`, aut: AUT, tes: TES }) });
    expect(r).toEqual({ ok: true, status: "confirmada" });
    expect(await comprou(db(), U, C)).toBe(true);
  });
  it("sem SOL de teste → saldo; outra falha → rede", async () => {
    const id = await abrir();
    expect(await pagarComZaeon(db(), { userId: U, compraId: id }, { semente: async () => new Uint8Array(32), enviar: async () => { throw new Error("Attempt to debit an account but found no record of a prior credit."); } })).toEqual({ ok: false, code: "saldo" });
    expect(await pagarComZaeon(db(), { userId: U, compraId: id }, { semente: async () => new Uint8Array(32), enviar: async () => { throw new Error("timeout"); } })).toEqual({ ok: false, code: "rede" });
  });
  it("a Phantom em outra rede: não achou na devnet → nao_encontrada (continua pendente)", async () => {
    const id = await abrir();
    expect(await confirmarCompra(db(), { userId: U, compraId: id, assinatura: "s", agora }, { buscar: async () => null })).toEqual({ ok: false, code: "nao_encontrada" });
    expect(st.compras[0].status).toBe("pendente");
  });
  it("pago DEPOIS dos 10 min, com a transação certa → confirma mesmo assim (o dinheiro saiu)", async () => {
    const id = await abrir();
    const tarde = new Date(agora.getTime() + 30 * 60_000);
    expect(await confirmarCompra(db(), { userId: U, compraId: id, assinatura: "s", agora: tarde }, { buscar: async () => txDe({ memo: `zaeon:compra:${id}`, aut: AUT, tes: TES }) })).toEqual({ ok: true, status: "confirmada" });
  });
  it("confirmar duas vezes é inofensivo; a mesma assinatura em outra compra → assinatura_usada", async () => {
    const id = await abrir();
    const b = { buscar: async () => txDe({ memo: `zaeon:compra:${id}`, aut: AUT, tes: TES }) };
    await confirmarCompra(db(), { userId: U, compraId: id, assinatura: "s", agora }, b);
    expect(await confirmarCompra(db(), { userId: U, compraId: id, assinatura: "s", agora }, b)).toEqual({ ok: true, status: "confirmada" });
    st.compras.push({ id: "k8", userId: U, cursoAutorId: "outro", status: "pendente", carteira: "zaeon", pagador: PAG, autorEndereco: AUT, tesouro: TES, lamportsAutor: 112_500_000n, lamportsZaeon: 12_500_000n, expiraEm: agora });
    expect(await confirmarCompra(db(), { userId: U, compraId: "k8", assinatura: "s", agora }, b)).toEqual({ ok: false, code: "assinatura_usada" });
  });
  it("de outra pessoa → nao_existe", async () => {
    const id = await abrir();
    expect(await confirmarCompra(db(), { userId: AUTOR, compraId: id, assinatura: "s", agora }, { buscar: async () => null })).toEqual({ ok: false, code: "nao_existe" });
  });
});
