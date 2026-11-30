/**
 * scripts/mercado-devnet-prova.ts — PROVA REAL na devnet do pagamento do marketplace (sem banco, sem app), com a MESMA
 * conferência do servidor:
 *   - com MERCADO_PROGRAMA_ID (o programa zaeon_mercado publicado): um comprador novo, abastecido pelo TESOURO
 *     (ZAEON_TESOURO_SEMENTE), compra um curso de um autor novo PELO PROGRAMA (90% autor / 10% tesouro + recibo) →
 *     verificarPrograma;
 *   - sem: o caminho antigo — 90% autor, 10% tesouro, memo zaeon:compra:<id> → verificarPagamento.
 * Uso: npx tsx scripts/mercado-devnet-prova.ts   (HELIUS_API_KEY → RPC da Helius)
 */
import { randomBytes } from "node:crypto";
import { RPC_DEVNET, base58, buscarTransacao, deBase58, enviar, novaChave, pedirAirdrop, publicaDe, saldoSol, LAMPORTS } from "../lib/solana/devnetTx";
import { dividir, memoDaCompra, usdEmLamports } from "../lib/mercado/preco";
import { verificarPagamento, verificarPrograma } from "../lib/mercado/verificar";
import { programaId, instrucaoComprarCurso, TESOURO_DO_PROGRAMA } from "../lib/mercado/programa";

const url = process.env.HELIUS_API_KEY ? `https://devnet.helius-rpc.com/?api-key=${encodeURIComponent(process.env.HELIUS_API_KEY)}` : RPC_DEVNET;
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
const explorer = (sig: string) => `https://explorer.solana.com/tx/${sig}?cluster=devnet`;

async function lida(assinatura: string) {
  for (let i = 0; i < 30; i++) { const tx = await buscarTransacao(url, assinatura).catch(() => null); if (tx) return tx; await espera(2_000); }
  return null;
}

/** o tesouro (env), se houver */
function tesouroDoEnv() {
  const s = process.env.ZAEON_TESOURO_SEMENTE?.trim();
  return s ? { semente: deBase58(s), endereco: base58(publicaDe(deBase58(s))) } : null;
}

/** um comprador com SOL: abastecido pelo tesouro (o faucet público fechou pra scripts) ou, sem tesouro, pelo faucet */
async function compradorComSol() {
  const c = novaChave(), t = tesouroDoEnv();
  if (t) {
    const sig = await enviar(url, t.semente, [{ transferir: { para: c.endereco, lamports: BigInt(0.3 * LAMPORTS) } }, { memo: "zaeon:abastecer" }]);
    console.log("tesouro → comprador:", explorer(sig));
  } else {
    console.log("airdrop", await pedirAirdrop(url, c.endereco, 1));
  }
  for (let i = 0; i < 30 && (await saldoSol(url, c.endereco).catch(() => 0)) < 0.2; i++) await espera(2_000);
  const saldo = await saldoSol(url, c.endereco);
  if (saldo < 0.2) throw new Error("sem SOL de teste — defina ZAEON_TESOURO_SEMENTE com o tesouro abastecido");
  return c;
}

async function main() {
  const programa = programaId();
  const comprador = await compradorComSol(), autor = novaChave();
  const total = usdEmLamports(10, 80);   // US$ 10 a US$ 80/SOL = 0,125 SOL (só a prova; o app usa a cotação ao vivo)
  const { autor: lAutor, zaeon: lZaeon } = dividir(total);
  console.log("comprador", comprador.endereco, "\nautor    ", autor.endereco);

  if (programa) {
    const id = randomBytes(12).toString("hex");
    console.log("programa ", programa, "\ntesouro  ", TESOURO_DO_PROGRAMA);
    const sig = await enviar(url, comprador.semente, [instrucaoComprarCurso({ programa, comprador: comprador.endereco, autor: autor.endereco, tesouro: TESOURO_DO_PROGRAMA, compraId: id, total })]);
    const v = verificarPrograma(await lida(sig), { programa, pagador: comprador.endereco, autor: autor.endereco, tesouro: TESOURO_DO_PROGRAMA, lamportsAutor: lAutor, lamportsZaeon: lZaeon, compraId: id, tipo: "curso" });
    console.log("compra pelo programa:", explorer(sig), "\nverificarPrograma:", v);
    if (v !== "ok") process.exitCode = 1;
    return;
  }

  const tesouro = tesouroDoEnv() ?? novaChave(), id = `prova${Date.now().toString(36)}`;
  const sig = await enviar(url, comprador.semente, [
    { transferir: { para: autor.endereco, lamports: lAutor } },
    { transferir: { para: tesouro.endereco, lamports: lZaeon } },
    { memo: memoDaCompra(id) },
  ]);
  const v = verificarPagamento(await lida(sig), { pagador: comprador.endereco, autor: autor.endereco, tesouro: tesouro.endereco, lamportsAutor: lAutor, lamportsZaeon: lZaeon, memo: memoDaCompra(id) });
  console.log("pagamento (System + memo):", explorer(sig), "\nverificarPagamento:", v);
  if (v !== "ok") process.exitCode = 1;
}

main().catch((e) => { console.error("falhou:", (e as Error).message); process.exitCode = 1; });
