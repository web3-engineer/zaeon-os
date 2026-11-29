/**
 * lib/mercado/programa.ts — a chamada ao PROGRAMA da Zaeon (`zaeon_mercado`, Anchor — solana/programs/zaeon_mercado)
 * montada sem SDK. Só servidor (usa o sha256 do Node via devnetTx).
 *   - comprar_curso: 90% autor / 10% tesouro; comprar_item: 100% tesouro;
 *   - dados = discriminador Anchor (sha256("global:<nome>")[0..8]) ‖ compra_id (os 12 bytes do ObjectId) ‖ total (u64 LE);
 *   - o RECIBO é o PDA ["recibo", comprador, compra_id]: a mesma compra não paga duas vezes na rede, e ninguém mais
 *     consegue criar o recibo de uma compra alheia antes do comprador (o comprador entra na semente).
 * Ligado por MERCADO_PROGRAMA_ID (o endereço do programa publicado); vazio → o checkout usa System + memo.
 */
import { createHash } from "node:crypto";
import { acharPda, deBase58, PROGRAMA_SISTEMA, type Instrucao } from "@/lib/solana/devnetTx";

/** o tesouro FIXO no programa (lib.rs: TESOURO) — o checkout recusa se o do env for outro */
export const TESOURO_DO_PROGRAMA = "88cajtC8Chh1tbR8aMnnkqXz9sQ73kqKmypkPakRHy59";

export function programaId(env: Record<string, string | undefined> = process.env): string | null {
  const s = env.MERCADO_PROGRAMA_ID?.trim();
  if (!s) return null;
  try { return deBase58(s).length === 32 ? s : null; } catch { return null; }
}

export const discriminador = (nome: string): Uint8Array => Uint8Array.from(createHash("sha256").update(`global:${nome}`).digest().subarray(0, 8));

function idBytes(compraId: string): Uint8Array {
  if (!/^[a-f0-9]{24}$/i.test(compraId)) throw new Error("compra sem ObjectId");
  return Uint8Array.from(Buffer.from(compraId, "hex"));
}

export const reciboDa = (comprador: string, compraId: string, programa: string): string =>
  acharPda([Buffer.from("recibo"), deBase58(comprador), idBytes(compraId)], programa).endereco;

function dados(nome: string, compraId: string, total: bigint): Uint8Array {
  const t = Buffer.alloc(8); t.writeBigUInt64LE(total);
  return Uint8Array.from([...discriminador(nome), ...idBytes(compraId), ...t]);
}

export function instrucaoComprarCurso(e: { programa: string; comprador: string; autor: string; tesouro: string; compraId: string; total: bigint }): Instrucao {
  return {
    programa: e.programa,
    contas: [
      { chave: e.comprador, assina: true, escreve: true },
      { chave: e.autor, assina: false, escreve: true },
      { chave: e.tesouro, assina: false, escreve: true },
      { chave: reciboDa(e.comprador, e.compraId, e.programa), assina: false, escreve: true },
      { chave: PROGRAMA_SISTEMA, assina: false, escreve: false },
    ],
    dados: dados("comprar_curso", e.compraId, e.total),
  };
}

export function instrucaoComprarItem(e: { programa: string; comprador: string; tesouro: string; compraId: string; total: bigint }): Instrucao {
  return {
    programa: e.programa,
    contas: [
      { chave: e.comprador, assina: true, escreve: true },
      { chave: e.tesouro, assina: false, escreve: true },
      { chave: reciboDa(e.comprador, e.compraId, e.programa), assina: false, escreve: true },
      { chave: PROGRAMA_SISTEMA, assina: false, escreve: false },
    ],
    dados: dados("comprar_item", e.compraId, e.total),
  };
}
