/**
 * tools/cloak-checkout/checkout.ts — o CHECKOUT PRIVADO do marketplace com a Cloak (Solana MAINNET, dinheiro real).
 *
 * A Cloak não tem devnet ("Cloak runs on Solana mainnet only, and there is no test network" — docs.cloak.ag). Então o
 * resto do marketplace roda na devnet e ESTE pagamento, um só, roda na mainnet com a carteira do próprio dono:
 *   1. o preço em US$ (5–20) vira lamports pela cotação ao vivo (CoinGecko) — a mesma conta do app (lib/mercado/preco);
 *   2. SHIELD: a carteira do comprador deposita na piscina da Cloak (transact) — o depósito vai pro pool, não pro autor;
 *   3. UNSHIELD: o pool paga o AUTOR (fullWithdraw) — no explorer não há transação ligando comprador → autor.
 * A taxa da Cloak (0,005 SOL + 0,3%) sai no saque; o mínimo de depósito é 0,01 SOL.
 *
 * Uso (o dono, com a carteira dele):
 *   SOLANA_RPC_URL=https://mainnet.helius-rpc.com/?api-key=… KEYPAIR_PATH=/caminho/id.json \
 *     npm run checkout -- <endereço do autor na mainnet> <US$> [--dry-run]
 * --dry-run calcula e mostra tudo sem enviar nada.
 */
import { readFileSync } from "node:fs";
import {
  CLOAK_PROGRAM_ID, CLOAK_PRODUCTION_RELAY_URL, MIN_DEPOSIT_LAMPORTS, NATIVE_SOL_MINT,
  address, createCloakRpc, createRecoverableDepositUtxo, createZeroUtxo, fullWithdraw, generateUtxoKeypair,
  getNkFromUtxoPrivateKey, signerFromSecretKey, transact, FIXED_FEE_LAMPORTS,
} from "@cloak.dev/sdk";
import { precoValido, usdEmLamports } from "../../lib/mercado/preco";

async function cotacaoUsd(): Promise<number> {
  const r = await fetch("https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd");
  const j = (await r.json()) as { solana?: { usd?: number } };
  const v = j.solana?.usd;
  if (!(typeof v === "number" && v > 0)) throw new Error("cotação do SOL indisponível — tente de novo");
  return v;
}

async function main() {
  const args = process.argv.slice(2).filter((a) => a !== "--dry-run");
  const seco = process.argv.includes("--dry-run");
  const [autorArg, usdArg] = args;
  const usd = Number(usdArg);
  if (!autorArg || !precoValido(usd)) throw new Error("Uso: npm run checkout -- <endereço do autor> <US$ de 5 a 20> [--dry-run]");
  const solUsd = await cotacaoUsd();
  const lamports = usdEmLamports(usd, solUsd);
  if (lamports < BigInt(MIN_DEPOSIT_LAMPORTS)) throw new Error("abaixo do depósito mínimo da Cloak (0,01 SOL)");
  // a tabela publicada da Cloak (0,005 SOL + 0,3%) — o withdrawFeeFor do SDK usa uma parte fixa menor e o próprio SDK
  // avisa que ela subestima o custo real do pool; mostramos a estimativa conservadora
  const taxa = BigInt(FIXED_FEE_LAMPORTS) + (lamports * 3n) / 1000n;
  console.log(`US$ ${usd} a US$ ${solUsd}/SOL = ${Number(lamports) / 1e9} SOL · taxa da Cloak no saque ≈ ${Number(taxa) / 1e9} SOL · o autor recebe ≈ ${Number(lamports - taxa) / 1e9} SOL`);
  if (seco) { console.log("--dry-run: nada enviado."); return; }
  const rpcUrl = process.env.SOLANA_RPC_URL, keypairPath = process.env.KEYPAIR_PATH;
  if (!rpcUrl || !keypairPath) throw new Error("Defina SOLANA_RPC_URL (mainnet) e KEYPAIR_PATH (o JSON da sua carteira)");

  const connection = createCloakRpc(rpcUrl);
  const signer = await signerFromSecretKey(Uint8Array.from(JSON.parse(readFileSync(keypairPath, "utf8"))));
  const autor = address(autorArg);
  const relayUrl = CLOAK_PRODUCTION_RELAY_URL;

  // a nota do depósito é de uma chave de uso único: depósito e saque acontecem nesta mesma execução
  const owner = await generateUtxoKeypair();
  const nk = getNkFromUtxoPrivateKey(owner.privateKey);
  const { utxo, noteSalt } = await createRecoverableDepositUtxo({ amount: lamports, viewingKeyNk: nk, ownerUtxoKeypair: owner, mintAddress: NATIVE_SOL_MINT });

  console.log("1/2 shield: depositando no pool da Cloak…");
  const deposito = await transact(
    { inputUtxos: [await createZeroUtxo(NATIVE_SOL_MINT)], outputUtxos: [utxo], externalAmount: lamports, depositor: signer.address },
    { connection, programId: CLOAK_PROGRAM_ID, relayUrl, depositorKeypair: signer, chainNoteViewingKeyNk: nk, chainNoteSalt: noteSalt, ownerUtxoKeypair: owner },
  );
  console.log("   depósito:", `https://solscan.io/tx/${deposito.signature}`);

  console.log("2/2 unshield: o pool paga o autor…");
  const saque = await fullWithdraw([deposito.outputUtxos[0]], autor, {
    connection, programId: CLOAK_PROGRAM_ID, relayUrl, depositorKeypair: signer, walletPublicKey: signer.address,
    chainNoteViewingKeyNk: nk, ownerUtxoKeypair: owner, cachedMerkleTree: deposito.merkleTree,
  });
  console.log("   pagamento ao autor:", `https://solscan.io/tx/${saque.signature}`);
  console.log("Pronto: o explorer mostra comprador → pool e pool → autor, sem ligar um ao outro.");
}

main().catch((e) => { console.error("falhou:", e instanceof Error ? e.message : String(e)); process.exitCode = 1; });
