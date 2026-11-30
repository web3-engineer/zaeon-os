/**
 * lib/solana/devnetTx.ts — transações da Solana SEM dependência (só o ed25519 nativo do Node): o cofre de cada usuário
 * (lib/cyber/cofre) assina daqui. O SDK oficial puxa pacotes com script de instalação que o vetting do CI barra
 * (scripts/vet-deps.mjs) — e o que o cofre precisa é pouco:
 *  - a CHAVE (ed25519: a semente de 32 bytes → a pública, que é o endereço em base58);
 *  - a MENSAGEM legada com 1 assinante (o cofre paga a taxa) e as instruções de MEMO (o registro de cada operação na
 *    rede, conferível no explorer) e de TRANSFERÊNCIA de SOL (o saque pro dono);
 *  - o RPC: saldo, blockhash, envio, faucet (devnet) e o status da assinatura.
 * Só servidor.
 */
import crypto from "crypto";

// ── base58 (o alfabeto do Bitcoin) — em lib/solana/base58, que também roda no navegador ──
import { base58, deBase58 } from "./base58";
export { base58, deBase58 };

// ── a CHAVE ed25519 ──
const PKCS8 = Buffer.from("302e020100300506032b657004220420", "hex");
const chavePrivada = (semente: Uint8Array) => crypto.createPrivateKey({ key: Buffer.concat([PKCS8, Buffer.from(semente)]), format: "der", type: "pkcs8" });
/** a pública (32 bytes) de uma semente */
export function publicaDe(semente: Uint8Array): Uint8Array {
  const der = crypto.createPublicKey(chavePrivada(semente)).export({ format: "der", type: "spki" }) as Buffer;
  return Uint8Array.from(der.subarray(der.length - 32));
}
/** uma chave nova: a semente (guardar CIFRADA) e o endereço */
export function novaChave(): { semente: Uint8Array; endereco: string } {
  const semente = Uint8Array.from(crypto.randomBytes(32));
  return { semente, endereco: base58(publicaDe(semente)) };
}
export const assinar = (semente: Uint8Array, msg: Uint8Array) => Uint8Array.from(crypto.sign(null, Buffer.from(msg), chavePrivada(semente)));

// ── a TRANSAÇÃO legada ──
import { compactU16 } from "./base58";
export { compactU16 };
export const PROGRAMA_MEMO = "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";
export const PROGRAMA_SISTEMA = "11111111111111111111111111111111";
/** uma conta de uma instrução genérica: quem assina e quem é escrito */
export type ContaIns = { chave: string; assina: boolean; escreve: boolean };
export type Instrucao =
  | { memo: string }
  | { transferir: { para: string; lamports: bigint } }
  /** chamar um programa qualquer (ex.: o zaeon_mercado): as contas na ordem que ele espera e os dados */
  | { programa: string; contas: readonly ContaIns[]; dados: Uint8Array };

/** a instrução no formato genérico (transferir e memo viram o mesmo formato) */
function generica(i: Instrucao, pagador: string): { programa: string; contas: readonly ContaIns[]; dados: Uint8Array } {
  if ("programa" in i) return i;
  if ("memo" in i) {
    const d = Buffer.from(i.memo, "utf8"); if (d.length > 566) throw new Error("memo grande demais");
    return { programa: PROGRAMA_MEMO, contas: [], dados: Uint8Array.from(d) };
  }
  const d = Buffer.alloc(12); d.writeUInt32LE(2, 0); d.writeBigUInt64LE(i.transferir.lamports, 4);   // (SystemInstruction::Transfer = 2)
  return { programa: PROGRAMA_SISTEMA, contas: [{ chave: pagador, assina: true, escreve: true }, { chave: i.transferir.para, assina: false, escreve: true }], dados: Uint8Array.from(d) };
}

/**
 * a MENSAGEM legada (o que se assina). As contas, sem repetir, na ordem da Solana: o pagador; quem assina e escreve;
 * quem só assina; quem só escreve; só leitura (os programas chamados entram aqui). Dentro de cada grupo, a ordem em que
 * apareceram. Cabeçalho: [nº de assinantes, assinantes só leitura, não assinantes só leitura].
 */
export function montarMensagem(pagador: string, blockhash: string, ins: readonly Instrucao[]): Uint8Array {
  const gs = ins.map((i) => generica(i, pagador));
  const papel = new Map<string, { assina: boolean; escreve: boolean }>([[pagador, { assina: true, escreve: true }]]);
  const junta = (chave: string, assina: boolean, escreve: boolean) => {
    const p = papel.get(chave);
    if (p) { p.assina ||= assina; p.escreve ||= escreve; } else papel.set(chave, { assina, escreve });
  };
  for (const g of gs) { for (const c of g.contas) junta(c.chave, c.assina, c.escreve); junta(g.programa, false, false); }
  const todas = [...papel.entries()];
  const grupo = (a: boolean, e: boolean) => todas.filter(([, p]) => p.assina === a && p.escreve === e).map(([k]) => k);
  const contas = [pagador, ...grupo(true, true).filter((k) => k !== pagador), ...grupo(true, false), ...grupo(false, true), ...grupo(false, false)];
  const idx = (k: string) => contas.indexOf(k);
  const bytes: number[] = [grupo(true, true).length + grupo(true, false).length, grupo(true, false).length, grupo(false, false).length, ...compactU16(contas.length)];
  for (const c of contas) { const b = deBase58(c); if (b.length !== 32) throw new Error(`conta inválida: ${c}`); bytes.push(...b); }
  const bh = deBase58(blockhash); if (bh.length !== 32) throw new Error("blockhash inválido"); bytes.push(...bh);
  bytes.push(...compactU16(gs.length));
  for (const g of gs) bytes.push(idx(g.programa), ...compactU16(g.contas.length), ...g.contas.map((c) => idx(c.chave)), ...compactU16(g.dados.length), ...g.dados);
  return Uint8Array.from(bytes);
}

// ── o PDA (endereço derivado de programa): sha256(sementes ‖ bump ‖ programa ‖ "ProgramDerivedAddress") FORA da curva ed25519 ──
const P_ED = 2n ** 255n - 19n;
const modP = (x: bigint) => ((x % P_ED) + P_ED) % P_ED;   // o % do BigInt guarda o sinal
const D_ED = modP(-121665n * inversoMod(121666n));
function potMod(b: bigint, e: bigint): bigint { let r = 1n; b %= P_ED; if (b < 0n) b += P_ED; while (e > 0n) { if (e & 1n) r = (r * b) % P_ED; b = (b * b) % P_ED; e >>= 1n; } return r; }
function inversoMod(a: bigint): bigint { return potMod(((a % P_ED) + P_ED) % P_ED, P_ED - 2n); }
/** os 32 bytes são um ponto válido da curva ed25519? (a mesma regra do decompress do curve25519-dalek) */
export function naCurva(bytes: Uint8Array): boolean {
  let y = 0n; for (let i = 31; i >= 0; i--) y = (y << 8n) | BigInt(i === 31 ? bytes[i] & 0x7f : bytes[i]);
  y %= P_ED;
  const yy = (y * y) % P_ED, u = (yy - 1n + P_ED) % P_ED, v = (D_ED * yy + 1n) % P_ED;
  const v3 = (v * v % P_ED) * v % P_ED, v7 = (v3 * v3 % P_ED) * v % P_ED;
  const x = (u * v3 % P_ED) * potMod(u * v7, (P_ED - 5n) / 8n) % P_ED;
  const vxx = (v * x % P_ED) * x % P_ED;
  return vxx === u || vxx === (P_ED - u) % P_ED;
}
export function acharPda(sementes: readonly Uint8Array[], programa: string): { endereco: string; bump: number } {
  const prog = deBase58(programa);
  if (prog.length !== 32) throw new Error("programa inválido");
  for (let bump = 255; bump >= 0; bump--) {
    const h = crypto.createHash("sha256");
    for (const s of sementes) { if (s.length > 32) throw new Error("semente grande demais"); h.update(s); }
    h.update(Uint8Array.of(bump)).update(prog).update("ProgramDerivedAddress");
    const end = Uint8Array.from(h.digest());
    if (!naCurva(end)) return { endereco: base58(end), bump };
  }
  throw new Error("nenhum bump serve");
}
/** a transação assinada, em base64 (o que o `sendTransaction` recebe) */
export function transacaoAssinada(semente: Uint8Array, blockhash: string, ins: readonly Instrucao[]): { base64: string; assinatura: string } {
  const pagador = base58(publicaDe(semente)), msg = montarMensagem(pagador, blockhash, ins), sig = assinar(semente, msg);
  return { base64: Buffer.concat([Buffer.from(compactU16(1)), Buffer.from(sig), Buffer.from(msg)]).toString("base64"), assinatura: base58(sig) };
}

// ── o RPC ──
export const RPC_DEVNET = "https://api.devnet.solana.com";
export async function rpc<T>(url: string, method: string, params: unknown[] = []): Promise<T> {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 12_000);
  try {
    const r = await fetch(url, { method: "POST", signal: ctl.signal, cache: "no-store", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
    const j = (await r.json()) as { result?: T; error?: { message?: string } };
    if (j.error || j.result === undefined) throw new Error(`RPC ${method}: ${j.error?.message ?? r.status}`);
    return j.result;
  } finally { clearTimeout(t); }
}
export const LAMPORTS = 1_000_000_000;
export const saldoSol = async (url: string, endereco: string) => (await rpc<{ value: number }>(url, "getBalance", [endereco, { commitment: "confirmed" }])).value / LAMPORTS;
/** assina e envia; devolve a assinatura (o id da transação no explorer) */
export async function enviar(url: string, semente: Uint8Array, ins: readonly Instrucao[]): Promise<string> {
  const { value } = await rpc<{ value: { blockhash: string } }>(url, "getLatestBlockhash", [{ commitment: "confirmed" }]);
  const tx = transacaoAssinada(semente, value.blockhash, ins);
  return rpc<string>(url, "sendTransaction", [tx.base64, { encoding: "base64", preflightCommitment: "confirmed" }]);
}
/** a transação já na rede, lida em JSON (o que o marketplace confere: quem pagou, quanto pra quem, o memo) */
export type TxParseada = {
  /** innerInstructions: as chamadas internas (CPIs) — as transferências que um programa fez */
  meta: { err: unknown; innerInstructions?: { index: number; instructions?: unknown[] }[] } | null;
  transaction: { message: { accountKeys: { pubkey: string; signer: boolean }[]; instructions: unknown[] } };
};
/** null = ainda não chegou (ou é de outra rede) */
export const buscarTransacao = (url: string, assinatura: string) =>
  rpc<TxParseada | null>(url, "getTransaction", [assinatura, { encoding: "jsonParsed", commitment: "confirmed", maxSupportedTransactionVersion: 0 }]);
/** o faucet da devnet (limitado por eles — pode recusar) */
export const pedirAirdrop = (url: string, endereco: string, sol: number) => rpc<string>(url, "requestAirdrop", [endereco, Math.round(sol * LAMPORTS)]);
