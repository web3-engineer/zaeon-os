/**
 * scripts/tesouro-keypair.ts — converte a semente do tesouro (ZAEON_TESOURO_SEMENTE, base58 de 32 bytes) no formato de
 * chave do CLI da Solana ([64 números]: semente ‖ pública) e ESCREVE no arquivo dado (600). Nunca imprime a semente.
 * Uso (o deploy chama): npx tsx scripts/tesouro-keypair.ts <arquivo>
 */
import { writeFileSync, chmodSync } from "node:fs";
import { deBase58, publicaDe, base58 } from "../lib/solana/devnetTx";

const destino = process.argv[2];
const s = process.env.ZAEON_TESOURO_SEMENTE?.trim();
if (!destino || !s) { console.error("uso: ZAEON_TESOURO_SEMENTE=… npx tsx scripts/tesouro-keypair.ts <arquivo>"); process.exit(1); }
const semente = deBase58(s);
if (semente.length !== 32) { console.error("ZAEON_TESOURO_SEMENTE inválida"); process.exit(1); }
const publica = publicaDe(semente);
writeFileSync(destino, JSON.stringify([...semente, ...publica]), { mode: 0o600 });
chmodSync(destino, 0o600);
console.log(base58(publica));   // só o endereço
