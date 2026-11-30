/**
 * lib/solana/base58.ts — base58 (o alfabeto do Bitcoin) e o inteiro compact-u16 da Solana. SEM dependência e sem Node:
 * o servidor (lib/solana/devnetTx) e o navegador (components/mercado/carteiras) usam o mesmo.
 */
const ALFABETO = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
export function base58(bytes: Uint8Array): string {
  let n = 0n; for (const b of bytes) n = n * 256n + BigInt(b);
  let s = ""; while (n > 0n) { s = ALFABETO[Number(n % 58n)] + s; n /= 58n; }
  for (const b of bytes) { if (b !== 0) break; s = "1" + s; }
  return s;
}
export function deBase58(s: string): Uint8Array {
  let n = 0n;
  for (const c of s) { const i = ALFABETO.indexOf(c); if (i < 0) throw new Error("base58 inválido"); n = n * 58n + BigInt(i); }
  const out: number[] = []; while (n > 0n) { out.unshift(Number(n % 256n)); n /= 256n; }
  for (const c of s) { if (c !== "1") break; out.unshift(0); }
  return Uint8Array.from(out);
}


/** o inteiro "compact-u16" da Solana (1 a 3 bytes) */
export function compactU16(n: number): number[] {
  const out: number[] = []; let v = n;
  for (;;) { let b = v & 0x7f; v >>= 7; if (v) { b |= 0x80; out.push(b); } else { out.push(b); return out; } }
}
