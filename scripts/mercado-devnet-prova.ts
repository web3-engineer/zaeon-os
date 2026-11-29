/**
 * scripts/mercado-devnet-prova.ts — PROVA REAL na devnet do pagamento do marketplace (sem banco, sem app):
 *   1. comprador novo (ou ZAEON_TESOURO_SEMENTE como comprador, se o faucet negar), autor e tesouro novos;
 *   2. SOL de teste pro comprador (faucet da devnet; com HELIUS_API_KEY usa o RPC da Helius);
 *   3. a transação de verdade: 90% autor, 10% tesouro, memo zaeon:compra:<id> (lib/solana/devnetTx, sem SDK);
 *   4. lê a transação na rede e roda a MESMA conferência do servidor (lib/mercado/verificar).
 * Uso: npx tsx scripts/mercado-devnet-prova.ts
 */
import { RPC_DEVNET, base58, buscarTransacao, deBase58, enviar, novaChave, pedirAirdrop, publicaDe, saldoSol } from "../lib/solana/devnetTx";
import { dividir, memoDaCompra, usdEmLamports } from "../lib/mercado/preco";
import { verificarPagamento } from "../lib/mercado/verificar";

const url = process.env.HELIUS_API_KEY ? `https://devnet.helius-rpc.com/?api-key=${encodeURIComponent(process.env.HELIUS_API_KEY)}` : RPC_DEVNET;
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const semEnv = process.env.ZAEON_TESOURO_SEMENTE?.trim();
  const comprador = semEnv ? { semente: deBase58(semEnv), endereco: base58(publicaDe(deBase58(semEnv))) } : novaChave();
  const autor = novaChave(), tesouro = novaChave();
  console.log("comprador", comprador.endereco, "\nautor    ", autor.endereco, "\ntesouro  ", tesouro.endereco);

  if ((await saldoSol(url, comprador.endereco)) < 0.2) {
    const sig = await pedirAirdrop(url, comprador.endereco, 1);
    console.log("airdrop", sig);
    for (let i = 0; i < 30 && (await saldoSol(url, comprador.endereco)) < 0.2; i++) await espera(2_000);
  }
  const saldo = await saldoSol(url, comprador.endereco);
  console.log("saldo do comprador:", saldo, "SOL");
  if (saldo < 0.2) throw new Error("sem SOL de teste (faucet negou) — defina ZAEON_TESOURO_SEMENTE com uma carteira devnet abastecida");

  const id = `prova${Date.now().toString(36)}`;
  const total = usdEmLamports(10, 80);   // US$ 10 a US$ 80/SOL = 0,125 SOL (só a prova; o app usa a cotação ao vivo)
  const { autor: lAutor, zaeon: lZaeon } = dividir(total);
  const assinatura = await enviar(url, comprador.semente, [
    { transferir: { para: autor.endereco, lamports: lAutor } },
    { transferir: { para: tesouro.endereco, lamports: lZaeon } },
    { memo: memoDaCompra(id) },
  ]);
  console.log("pagamento", assinatura);

  let tx = null;
  for (let i = 0; i < 30 && !tx; i++) { tx = await buscarTransacao(url, assinatura); if (!tx) await espera(2_000); }
  const v = verificarPagamento(tx, { pagador: comprador.endereco, autor: autor.endereco, tesouro: tesouro.endereco, lamportsAutor: lAutor, lamportsZaeon: lZaeon, memo: memoDaCompra(id) });
  console.log("verificarPagamento:", v);
  console.log(`https://explorer.solana.com/tx/${assinatura}?cluster=devnet`);
  if (v !== "ok") process.exitCode = 1;
}

main().catch((e) => { console.error("falhou:", (e as Error).message); process.exitCode = 1; });
