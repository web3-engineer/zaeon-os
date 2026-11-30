/** Marketplace na devnet · checkout (cotação travada 10 min), pagar com a carteira Zaeon, confirmar pela rede. */
import { describe, it, expect, beforeEach, vi } from "vitest";
import { instrucoesDaCompra, abrirCheckout, pagarComZaeon, confirmarCompra, comprou, comprouItem, comprouCursoEstudo, type DbCompra } from "./compra";
import { TESOURO_DO_PROGRAMA, instrucaoComprarCurso, instrucaoComprarItem, reciboDa, discriminador } from "./programa";
import { montarMensagem, PROGRAMA_SISTEMA } from "@/lib/solana/devnetTx";
import { deBase58, base58, novaChave } from "@/lib/solana/devnetTx";
import { txDe } from "./verificar.test";

const U = "a".repeat(24), AUTOR = "b".repeat(24), C = "c".repeat(24);
const PAG = "Pag1111111111111111111111111111111111111111", AUT = novaChave().endereco, TES = novaChave().endereco;
const EXT = "86xCnPeV69n6t3DnyGvkKobf9FdN2H9oiVDdaMpo2MMY";
const agora = new Date("2026-11-28T12:00:00Z");
let st: any;
/** a transação assinada ANTES de enviar (a assinatura já existe); `erro` = o envio falha */
const preparar = (erro?: Error, assinatura = "sig1") => {
  const transmitir = vi.fn(async () => { if (erro) throw erro; });
  return { fn: vi.fn(async () => ({ assinatura, transmitir })), transmitir };
};
const casa = (r: any, w: any) => Object.entries(w).every(([k, v]: any) => {
  if (v && typeof v === "object" && !(v instanceof Date)) {
    if ("in" in v) return v.in.includes(r[k]);
    if ("not" in v) return r[k] !== v.not;
    if ("gt" in v) return r[k] > v.gt;
  }
  return r[k] === v;
});
const db = (): DbCompra => ({
  cursoEstudo: { findUnique: async ({ where }) => (st.estudos ?? []).find((c: any) => c.slug === where.slug) ?? null },
  cursoAutor: { findUnique: async ({ where }) => st.cursos.find((c: any) => c.slug === where.slug) ?? null },
  compra: {
    findFirst: async ({ where }) => st.compras.find((c: any) => casa(c, where)) ?? null,
    count: async ({ where }) => st.compras.filter((c: any) => casa(c, where)).length,
    create: async ({ data }) => { const r = { id: (st.compras.length + 1).toString(16).padStart(24, "c"), assinatura: null, ...data } as any; st.compras.push(r); return r; },
    updateMany: async ({ where, data }) => { const rs = st.compras.filter((c: any) => casa(c, where)); rs.forEach((r: any) => Object.assign(r, data)); return { count: rs.length }; },
  },
});
const deps = (over: any = {}) => ({
  cotar: async () => ({ solUsd: 80 }),
  carteiraDe: async (uid: string) => ({ endereco: uid === AUTOR ? AUT : PAG }),
  enderecoDe: async (uid: string) => (uid === AUTOR ? AUT : PAG),
  tesouro: TES,
  blockhash: async () => base58(new Uint8Array(32).fill(7)),
  buscar: async () => null,
  ...over,
});

beforeEach(() => {
  st = { cursos: [{ id: C, slug: "contas-na-solana", autorId: AUTOR, precoUsd: 10, status: "publicado", titulo: "Contas na Solana" }], compras: [] };
});

describe("abrirCheckout", () => {
  it("a carteira do AUTOR só dá o endereço: o checkout de outra pessoa não abastece a carteira dele", async () => {
    const carteiraDe = vi.fn(async (uid: string) => ({ endereco: uid === AUTOR ? AUT : PAG }));
    await abrirCheckout(db(), { userId: U, slug: "contas-na-solana", carteira: "zaeon", agora }, deps({ carteiraDe }));
    expect(carteiraDe.mock.calls.map((c) => c[0])).toEqual([U]);
    expect(st.compras[0].autorEndereco).toBe(AUT);
  });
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
    const prep = preparar();
    expect(await pagarComZaeon(db(), { userId: U, compraId: id, agora }, { semente: async () => new Uint8Array(32), preparar: prep.fn, buscar: async () => null })).toEqual({ ok: true, assinatura: "sig1" });
    expect((prep.fn.mock.calls[0] as any)[1]).toEqual([
      { transferir: { para: AUT, lamports: 112_500_000n } }, { transferir: { para: TES, lamports: 12_500_000n } }, { memo: `zaeon:compra:${id}` },
    ]);
    const r = await confirmarCompra(db(), { userId: U, compraId: id, assinatura: "sig1", agora }, { buscar: async () => txDe({ memo: `zaeon:compra:${id}`, aut: AUT, tes: TES }) });
    expect(r).toEqual({ ok: true, status: "confirmada" });
    expect(await comprou(db(), U, C)).toBe(true);
  });
  it("sem SOL de teste → saldo; outra falha → rede", async () => {
    const id = await abrir();
    const semSaldo = preparar(new Error("Attempt to debit an account but found no record of a prior credit."));
    expect(await pagarComZaeon(db(), { userId: U, compraId: id, agora }, { semente: async () => new Uint8Array(32), preparar: semSaldo.fn, buscar: async () => null })).toEqual({ ok: false, code: "saldo" });
    expect(st.compras[0].assinatura).toBeNull();
    // pelo programa, a falta de SOL vem do System dentro da CPI: "custom program error: 0x1"
    const cpi = preparar(new Error("Transaction simulation failed: Error processing Instruction 0: custom program error: 0x1"));
    expect(await pagarComZaeon(db(), { userId: U, compraId: id, agora }, { semente: async () => new Uint8Array(32), preparar: cpi.fn, buscar: async () => null })).toEqual({ ok: false, code: "saldo" });
    expect(st.compras[0].assinatura).toBeNull();
    const outroErro = preparar(new Error("custom program error: 0x1770"));
    expect(await pagarComZaeon(db(), { userId: U, compraId: id, agora }, { semente: async () => new Uint8Array(32), preparar: outroErro.fn, buscar: async () => null })).toEqual({ ok: false, code: "rede" });
    st.compras[0].assinatura = null; st.compras[0].pagaEm = null;
    const caiu = preparar(new Error("timeout"));
    expect(await pagarComZaeon(db(), { userId: U, compraId: id, agora }, { semente: async () => new Uint8Array(32), preparar: caiu.fn, buscar: async () => null })).toEqual({ ok: false, code: "rede" });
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

describe("revisão · pagar não cobra duas vezes nem perde a compra", () => {
  const abrir = async (o: any = {}) => (await abrirCheckout(db(), { userId: U, slug: "contas-na-solana", carteira: "zaeon", agora }, deps(o)) as any).compraId as string;
  const sem = async () => new Uint8Array(32);
  it("clicar em pagar de novo (ou outra aba) → não envia outra transação", async () => {
    const id = await abrir();
    const p = preparar();
    await pagarComZaeon(db(), { userId: U, compraId: id, agora }, { semente: sem, preparar: p.fn, buscar: async () => null });
    const p2 = preparar(undefined, "sig2");
    expect(await pagarComZaeon(db(), { userId: U, compraId: id, agora: new Date(agora.getTime() + 20_000) }, { semente: sem, preparar: p2.fn, buscar: async () => null })).toEqual({ ok: true, assinatura: "sig1" });
    expect(p2.transmitir).not.toHaveBeenCalled();
  });
  it("o envio deu timeout mas a transação entrou → pagar de novo devolve a MESMA assinatura", async () => {
    const id = await abrir();
    await pagarComZaeon(db(), { userId: U, compraId: id, agora }, { semente: sem, preparar: preparar(new Error("timeout")).fn, buscar: async () => null });
    const p2 = preparar(undefined, "sig2");
    const r = await pagarComZaeon(db(), { userId: U, compraId: id, agora: new Date(agora.getTime() + 5 * 60_000) }, { semente: sem, preparar: p2.fn, buscar: async () => txDe({ memo: `zaeon:compra:${id}`, aut: AUT, tes: TES }) as any });
    expect(r).toEqual({ ok: true, assinatura: "sig1" });
    expect(p2.transmitir).not.toHaveBeenCalled();
  });
  it("já comprou por outro caminho → ja_comprado, nada enviado", async () => {
    const id = await abrir();
    st.compras.push({ id: "k9", userId: U, cursoAutorId: C, status: "confirmada" });
    const p = preparar();
    expect(await pagarComZaeon(db(), { userId: U, compraId: id, agora }, { semente: sem, preparar: p.fn, buscar: async () => null })).toEqual({ ok: false, code: "ja_comprado" });
    expect(p.transmitir).not.toHaveBeenCalled();
  });
  it("checkout vencido (cotação de mais de 10 min) → expirado, nada enviado", async () => {
    const id = await abrir();
    const p = preparar();
    expect(await pagarComZaeon(db(), { userId: U, compraId: id, agora: new Date(agora.getTime() + 11 * 60_000) }, { semente: sem, preparar: p.fn, buscar: async () => null })).toEqual({ ok: false, code: "expirado" });
    expect(st.compras[0].status).toBe("expirada");
    expect(p.transmitir).not.toHaveBeenCalled();
  });
  it("Phantom: a assinatura que ainda não apareceu fica GUARDADA; reabrir o checkout depois confirma a compra", async () => {
    const id = (await abrirCheckout(db(), { userId: U, slug: "contas-na-solana", carteira: "externa", enderecoExterno: EXT, agora }, deps()) as any).compraId;
    expect(await confirmarCompra(db(), { userId: U, compraId: id, assinatura: "sigP", agora }, { buscar: async () => null })).toEqual({ ok: false, code: "nao_encontrada" });
    expect(st.compras[0].assinatura).toBe("sigP");
    const tx = { ...txDe({ memo: `zaeon:compra:${id}`, aut: AUT, tes: TES }) } as any;
    tx.transaction.message.accountKeys[0].pubkey = EXT; tx.transaction.message.instructions.forEach((i: any) => { if (i.parsed?.info) i.parsed.info.source = EXT; });
    const r = await abrirCheckout(db(), { userId: U, slug: "contas-na-solana", carteira: "zaeon", agora: new Date(agora.getTime() + 60 * 60_000) }, deps({ buscar: async () => tx }));
    expect(r).toEqual({ ok: false, code: "ja_comprado" });
    expect(st.compras[0].status).toBe("confirmada");
  });
  it("a transação de uma compra não confirma outra (o memo é de uma só)", async () => {
    const a = await abrir();
    st.cursos.push({ id: "c2", slug: "outro", autorId: AUTOR, precoUsd: 10, status: "publicado", titulo: "Outro" });
    const b = (await abrirCheckout(db(), { userId: U, slug: "outro", carteira: "zaeon", agora }, deps()) as any).compraId;
    expect(await confirmarCompra(db(), { userId: U, compraId: b, assinatura: "sA", agora }, { buscar: async () => txDe({ memo: `zaeon:compra:${a}`, aut: AUT, tes: TES }) as any })).toEqual({ ok: false, code: "memo_errado" });
  });
});

describe("item do catálogo (pago 100% pro tesouro da Zaeon — não tem autor)", () => {
  const depsItem = (over: any = {}) => deps({ itemPago: async (id: string) => (id === "ps5-rev" ? { id, titulo: "Engenharia reversa do PS5", precoUsd: 20 } : null), ...over });
  const txItem = (memo: string, lamports = 250_000_000) => ({
    meta: { err: null },
    transaction: { message: {
      accountKeys: [{ pubkey: PAG, signer: true }, { pubkey: TES, signer: false }],
      instructions: [{ program: "system", parsed: { type: "transfer", info: { source: PAG, destination: TES, lamports } } }, { program: "spl-memo", parsed: memo }],
    } },
  });
  it("US$ 20 a 80 → 0,25 SOL, TUDO pro tesouro, uma transferência só + memo", async () => {
    const r: any = await abrirCheckout(db(), { userId: U, itemId: "ps5-rev", carteira: "zaeon", agora }, depsItem());
    expect(r).toMatchObject({ ok: true, usd: 20, sol: 0.25, lamports: "250000000" });
    expect(st.compras[0]).toMatchObject({ itemId: "ps5-rev", autorEndereco: TES, tesouro: TES, lamportsAutor: 0n, lamportsZaeon: 250_000_000n });
    expect(st.compras[0].cursoAutorId).toBeUndefined();
    const prep = preparar();
    await pagarComZaeon(db(), { userId: U, compraId: r.compraId, agora }, { semente: async () => new Uint8Array(32), preparar: prep.fn, buscar: async () => null });
    expect((prep.fn.mock.calls[0] as any)[1]).toEqual([{ transferir: { para: TES, lamports: 250_000_000n } }, { memo: `zaeon:compra:${r.compraId}` }]);
  });
  it("a rede confere o valor pro tesouro → confirmada; menos que o preço → valor_errado", async () => {
    const r: any = await abrirCheckout(db(), { userId: U, itemId: "ps5-rev", carteira: "zaeon", agora }, depsItem());
    const memo = `zaeon:compra:${r.compraId}`;
    expect(await confirmarCompra(db(), { userId: U, compraId: r.compraId, assinatura: "s-pouco", agora }, { buscar: async () => txItem(memo, 249_999_999) as any })).toEqual({ ok: false, code: "valor_errado" });
    expect(await confirmarCompra(db(), { userId: U, compraId: r.compraId, assinatura: "s-ok", agora }, { buscar: async () => txItem(memo) as any })).toEqual({ ok: true, status: "confirmada" });
    expect(await comprouItem(db(), U, "ps5-rev")).toBe(true);
    expect(await abrirCheckout(db(), { userId: U, itemId: "ps5-rev", carteira: "zaeon", agora }, depsItem())).toEqual({ ok: false, code: "ja_comprado" });
  });
  it("item grátis ou que não existe → nao_existe (o preço sai do servidor, nunca do navegador)", async () => {
    expect(await abrirCheckout(db(), { userId: U, itemId: "octa-code", carteira: "zaeon", agora }, depsItem())).toEqual({ ok: false, code: "nao_existe" });
    expect(st.compras).toHaveLength(0);
  });
  it("comprar o item não conta como comprar um curso de autor (e vice-versa)", async () => {
    st.compras.push({ id: "kx", userId: U, cursoAutorId: C, status: "confirmada" });
    expect(await comprouItem(db(), U, "ps5-rev")).toBe(false);
  });
});

describe("pelo PROGRAMA zaeon_mercado (MERCADO_PROGRAMA_ID ligado)", () => {
  const PROG = "9kNZtQXrRFap2qQa7Y4Ra2ML8tagkjG1yUTM9M1AFg2V";
  const TP = TESOURO_DO_PROGRAMA;
  const dp = (over: any = {}) => deps({ tesouro: TP, programa: PROG, itemPago: async (id: string) => (id === "ps5-rev" ? { id, titulo: "PS5", precoUsd: 20 } : null), ...over });
  const dadosB58 = (nome: string, id: string, total: bigint) => { const t = Buffer.alloc(8); t.writeBigUInt64LE(total); return base58(Uint8Array.from([...discriminador(nome), ...Buffer.from(id, "hex"), ...t])); };
  const tr = (para: string, lamports: number) => ({ program: "system", parsed: { type: "transfer", info: { source: PAG, destination: para, lamports } } });
  const txCurso = (id: string) => ({
    meta: { err: null, innerInstructions: [{ index: 0, instructions: [tr(AUT, 112_500_000), tr(TP, 12_500_000)] }] },
    transaction: { message: { accountKeys: [{ pubkey: PAG, signer: true }], instructions: [{ programId: PROG, accounts: [PAG, AUT, TP, reciboDa(PAG, id, PROG), PROGRAMA_SISTEMA], data: dadosB58("comprar_curso", id, 125_000_000n) }] } },
  }) as any;

  it("o checkout nasce no programa (grava o endereço) e a carteira Zaeon paga com UMA chamada ao programa", async () => {
    const r: any = await abrirCheckout(db(), { userId: U, slug: "contas-na-solana", carteira: "zaeon", agora }, dp());
    expect(st.compras[0]).toMatchObject({ programa: PROG, tesouro: TP, lamportsAutor: 112_500_000n, lamportsZaeon: 12_500_000n });
    const prep = preparar();
    await pagarComZaeon(db(), { userId: U, compraId: r.compraId, agora }, { semente: async () => new Uint8Array(32), preparar: prep.fn, buscar: async () => null });
    expect((prep.fn.mock.calls[0] as any)[1]).toEqual([instrucaoComprarCurso({ programa: PROG, comprador: PAG, autor: AUT, tesouro: TP, compraId: r.compraId, total: 125_000_000n })]);
  });
  it("Phantom/Solflare: a mensagem pra assinar é a chamada ao programa", async () => {
    const r: any = await abrirCheckout(db(), { userId: U, slug: "contas-na-solana", carteira: "externa", enderecoExterno: EXT, agora }, dp());
    const esperada = montarMensagem(EXT, base58(new Uint8Array(32).fill(7)), [instrucaoComprarCurso({ programa: PROG, comprador: EXT, autor: AUT, tesouro: TP, compraId: r.compraId, total: 125_000_000n })]);
    expect([...deBase58(r.mensagem)]).toEqual([...esperada]);
  });
  it("item pelo programa: comprar_item, tudo pro tesouro", async () => {
    const r: any = await abrirCheckout(db(), { userId: U, itemId: "ps5-rev", carteira: "zaeon", agora }, dp());
    const prep = preparar();
    await pagarComZaeon(db(), { userId: U, compraId: r.compraId, agora }, { semente: async () => new Uint8Array(32), preparar: prep.fn, buscar: async () => null });
    expect((prep.fn.mock.calls[0] as any)[1]).toEqual([instrucaoComprarItem({ programa: PROG, comprador: PAG, tesouro: TP, compraId: r.compraId, total: 250_000_000n })]);
  });
  it("confirmar: lê a chamada ao programa na rede → confirmada; a transação do caminho antigo NÃO vale", async () => {
    const r: any = await abrirCheckout(db(), { userId: U, slug: "contas-na-solana", carteira: "zaeon", agora }, dp());
    expect(await confirmarCompra(db(), { userId: U, compraId: r.compraId, assinatura: "s-velha", agora }, { buscar: async () => txDe({ memo: `zaeon:compra:${r.compraId}`, aut: AUT, tes: TP }) as any })).toEqual({ ok: false, code: "memo_errado" });
    expect(await confirmarCompra(db(), { userId: U, compraId: r.compraId, assinatura: "s-prog", agora }, { buscar: async () => txCurso(r.compraId) })).toEqual({ ok: true, status: "confirmada" });
  });
  it("compra pendente de ANTES (sem programa gravado) continua conferida pelo caminho antigo, mesmo com o programa ligado", async () => {
    const r: any = await abrirCheckout(db(), { userId: U, slug: "contas-na-solana", carteira: "zaeon", agora }, deps());
    expect(st.compras[0].programa).toBeUndefined();
    expect(await confirmarCompra(db(), { userId: U, compraId: r.compraId, assinatura: "s1", agora }, { buscar: async () => txDe({ memo: `zaeon:compra:${r.compraId}`, aut: AUT, tes: TES }) as any })).toEqual({ ok: true, status: "confirmada" });
  });
  it("checkout aberto pelo caminho antigo não é reaproveitado depois de ligar o programa", async () => {
    const a: any = await abrirCheckout(db(), { userId: U, slug: "contas-na-solana", carteira: "zaeon", agora }, deps({ tesouro: TP }));
    const b: any = await abrirCheckout(db(), { userId: U, slug: "contas-na-solana", carteira: "zaeon", agora }, dp());
    expect(b.compraId).not.toBe(a.compraId);
    expect(st.compras.find((c: any) => c.id === b.compraId).programa).toBe(PROG);
  });
  it("tesouro do env ≠ o fixo no programa → recusa antes de montar (a compra falharia na rede)", async () => {
    expect(await abrirCheckout(db(), { userId: U, slug: "contas-na-solana", carteira: "zaeon", agora }, dp({ tesouro: TES }))).toEqual({ ok: false, code: "tesouro_diferente" });
    expect(st.compras).toHaveLength(0);
  });
});

describe("curso do estudo", () => {
  const E = "e".repeat(24);
  beforeEach(() => { st.estudos = [{ id: E, slug: "estudo-de-contas", autorId: AUTOR, precoUsd: 10, status: "publicado", titulo: "Estudo de contas" }]; });
  it("checkout do curso do estudo: 90/10 pro dono do estudo, chave cursoEstudoId", async () => {
    const r: any = await abrirCheckout(db(), { userId: U, estudoSlug: "estudo-de-contas", carteira: "zaeon", agora }, deps());
    expect(r.ok).toBe(true);
    expect(st.compras[0]).toMatchObject({ cursoEstudoId: E, autorEndereco: AUT, lamportsAutor: 112_500_000n, lamportsZaeon: 12_500_000n });
    expect(st.compras[0].cursoAutorId).toBeUndefined();
    expect(st.compras[0].itemId).toBeUndefined();
  });
  it("o dono não compra o próprio (proprio)", async () => {
    expect(await abrirCheckout(db(), { userId: AUTOR, estudoSlug: "estudo-de-contas", carteira: "zaeon", agora }, deps())).toEqual({ ok: false, code: "proprio" });
  });
  it("retirado ou inexistente não vende (nao_existe)", async () => {
    st.estudos[0].status = "retirado";
    expect(await abrirCheckout(db(), { userId: U, estudoSlug: "estudo-de-contas", carteira: "zaeon", agora }, deps())).toEqual({ ok: false, code: "nao_existe" });
    expect(await abrirCheckout(db(), { userId: U, estudoSlug: "nada", carteira: "zaeon", agora }, deps())).toEqual({ ok: false, code: "nao_existe" });
  });
  it("já comprado (ja_comprado)", async () => {
    st.compras.push({ id: "k9", userId: U, cursoEstudoId: E, status: "confirmada" });
    expect(await comprouCursoEstudo(db(), U, E)).toBe(true);
    expect(await abrirCheckout(db(), { userId: U, estudoSlug: "estudo-de-contas", carteira: "zaeon", agora }, deps())).toEqual({ ok: false, code: "ja_comprado" });
  });
  it("pelo programa: vai como curso (90/10 pro dono), não como item", async () => {
    const programa = "9kNZPnRdgfpLtbSbEd9Wo3bJRiXyBuwFsEc5MnXAFg2V";
    const r: any = await abrirCheckout(db(), { userId: U, estudoSlug: "estudo-de-contas", carteira: "zaeon", agora }, deps({ programa, tesouro: TESOURO_DO_PROGRAMA, enderecoDe: async () => AUT }));
    expect(r.ok).toBe(true);
    const c = st.compras[0];
    expect(instrucoesDaCompra(c)).toEqual([instrucaoComprarCurso({ programa, comprador: PAG, autor: AUT, tesouro: TESOURO_DO_PROGRAMA, compraId: c.id, total: 125_000_000n })]);
  });
});
