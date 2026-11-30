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
 * --dry-run calcula e mostra tudo sem enviar nada. Antes de enviar, pede que você digite SIM.
 *
 * NÃO PERDE O DEPÓSITO: antes do shield, a chave da nota (de uso único) vai pra recuperacao-<hora>.json (só você lê,
 * fora do git); depois do depósito, a nota também. Se o saque falhar (relay fora, Ctrl-C), rode:
 *   npm run checkout -- --recuperar recuperacao-<hora>.json
 * que faz só o saque pro autor.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import {
  CLOAK_PROGRAM_ID, CLOAK_PRODUCTION_RELAY_URL, MIN_DEPOSIT_LAMPORTS, NATIVE_SOL_MINT,
  address, createCloakRpc, createRecoverableDepositUtxo, createZeroUtxo, fullWithdraw, generateUtxoKeypair,
  getNkFromUtxoPrivateKey, signerFromSecretKey, transact, FIXED_FEE_LAMPORTS, serializeUtxo, deserializeUtxo,
  type UtxoKeypair, type Utxo,
} from "@cloak.dev/sdk";

type Recuperacao = { privateKey: string; publicKey: string; noteSalt: string; lamports: string; autor: string; criadoEm: string; deposito?: string; nota?: string; saque?: string };
const salvar = (arq: string, r: Recuperacao) => writeFileSync(arq, JSON.stringify(r, null, 2), { mode: 0o600 });

async function sacar(arq: string, r: Recuperacao, nota: Utxo, owner: UtxoKeypair, cachedMerkleTree?: unknown) {
  const rpcUrl = process.env.SOLANA_RPC_URL, keypairPath = process.env.KEYPAIR_PATH;
  if (!rpcUrl || !keypairPath) throw new Error("Defina SOLANA_RPC_URL (mainnet) e KEYPAIR_PATH (o JSON da sua carteira)");
  const connection = createCloakRpc(rpcUrl);
  const signer = await signerFromSecretKey(Uint8Array.from(JSON.parse(readFileSync(keypairPath, "utf8"))));
  console.log("2/2 unshield: o pool paga o autor…");
  const saque = await fullWithdraw([nota], address(r.autor), {
    connection, programId: CLOAK_PROGRAM_ID, relayUrl: CLOAK_PRODUCTION_RELAY_URL, depositorKeypair: signer, walletPublicKey: signer.address,
    chainNoteViewingKeyNk: getNkFromUtxoPrivateKey(owner.privateKey), ownerUtxoKeypair: owner, ...(cachedMerkleTree ? { cachedMerkleTree: cachedMerkleTree as never } : {}),
  });
  salvar(arq, { ...r, saque: saque.signature });
  console.log("   pagamento ao autor:", `https://solscan.io/tx/${saque.signature}`);
}

async function recuperar(arq: string) {
  const r = JSON.parse(readFileSync(arq, "utf8")) as Recuperacao;
  if (r.saque) { console.log("Este checkout já foi sacado:", `https://solscan.io/tx/${r.saque}`); return; }
  if (!r.nota) throw new Error("O depósito não chegou a ser registrado neste arquivo: confira no Solscan se ele saiu antes de tentar de novo.");
  const owner: UtxoKeypair = { privateKey: BigInt(r.privateKey), publicKey: BigInt(r.publicKey) };
  await sacar(arq, r, await deserializeUtxo(Uint8Array.from(Buffer.from(r.nota, "base64"))), owner);
}
import { precoValido, usdEmLamports } from "../../lib/mercado/preco";

async function cotacaoUsd(): Promise<number> {
  const r = await fetch("https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd");
  const j = (await r.json()) as { solana?: { usd?: number } };
  const v = j.solana?.usd;
  if (!(typeof v === "number" && v > 0)) throw new Error("cotação do SOL indisponível — tente de novo");
  return v;
}

async function main() {
  const iRec = process.argv.indexOf("--recuperar");
  if (iRec >= 0) return recuperar(process.argv[iRec + 1] ?? "");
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
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const ok = (await rl.question(`Isto envia ${Number(lamports) / 1e9} SOL DE VERDADE (mainnet). Digite SIM para continuar: `)).trim();
  rl.close();
  if (ok !== "SIM") { console.log("Cancelado: nada enviado."); return; }

  const connection = createCloakRpc(rpcUrl);
  const signer = await signerFromSecretKey(Uint8Array.from(JSON.parse(readFileSync(keypairPath, "utf8"))));
  const autor = address(autorArg);
  const relayUrl = CLOAK_PRODUCTION_RELAY_URL;

  // a nota do depósito é de uma chave de uso único — salva ANTES de qualquer envio, pra o saque poder ser refeito
  const owner = await generateUtxoKeypair();
  const nk = getNkFromUtxoPrivateKey(owner.privateKey);
  const { utxo, noteSalt } = await createRecoverableDepositUtxo({ amount: lamports, viewingKeyNk: nk, ownerUtxoKeypair: owner, mintAddress: NATIVE_SOL_MINT });
  const arq = `recuperacao-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
  const rec: Recuperacao = { privateKey: owner.privateKey.toString(), publicKey: owner.publicKey.toString(), noteSalt: noteSalt.toString(), lamports: lamports.toString(), autor: String(autor), criadoEm: new Date().toISOString() };
  salvar(arq, rec);
  console.log(`(chave de recuperação em ${arq} — guarde até o saque sair)`);

  console.log("1/2 shield: depositando no pool da Cloak…");
  const deposito = await transact(
    { inputUtxos: [await createZeroUtxo(NATIVE_SOL_MINT)], outputUtxos: [utxo], externalAmount: lamports, depositor: signer.address },
    { connection, programId: CLOAK_PROGRAM_ID, relayUrl, depositorKeypair: signer, chainNoteViewingKeyNk: nk, chainNoteSalt: noteSalt, ownerUtxoKeypair: owner },
  );
  console.log("   depósito:", `https://solscan.io/tx/${deposito.signature}`);
  const comNota: Recuperacao = { ...rec, deposito: deposito.signature, nota: Buffer.from(serializeUtxo(deposito.outputUtxos[0])).toString("base64") };
  salvar(arq, comNota);

  try {
    await sacar(arq, comNota, deposito.outputUtxos[0], owner, deposito.merkleTree);
  } catch (e) {
    console.error(`O saque falhou (${e instanceof Error ? e.message : String(e)}). O SOL está no pool e NÃO se perdeu: rode`);
    console.error(`  npm run checkout -- --recuperar ${arq}`);
    throw e;
  }
  console.log("Pronto: o explorer mostra comprador → pool e pool → autor, sem ligar um ao outro.");
}

main().catch((e) => { console.error("falhou:", e instanceof Error ? e.message : String(e)); process.exitCode = 1; });
