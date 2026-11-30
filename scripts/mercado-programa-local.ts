/**
 * scripts/mercado-programa-local.ts — PROVA na rede LOCAL do programa zaeon_mercado com o MESMO código do app
 * (lib/mercado/programa monta a chamada, lib/solana/devnetTx assina e envia, lib/mercado/verificar confere):
 *   1. curso: 90% autor / 10% tesouro + recibo; a conferência do servidor dá "ok";
 *   2. item: 100% tesouro + recibo; "ok";
 *   3. pagar a MESMA compra de novo falha (o recibo já existe).
 * Antes: solana-test-validator --reset --ledger solana/test-ledger --bpf-program <PROGRAMA> solana/target/deploy/zaeon_mercado.so
 * Uso: npx tsx scripts/mercado-programa-local.ts [rpc=http://127.0.0.1:8899] [programa=9kNZ…]
 * (Na devnet, o mesmo vale com MERCADO_PROGRAMA_ID: scripts/mercado-devnet-prova.ts.)
 */
import { randomBytes } from "node:crypto";
import { buscarTransacao, enviar, novaChave, pedirAirdrop, rpc, saldoSol, LAMPORTS } from "../lib/solana/devnetTx";
import { dividir, usdEmLamports } from "../lib/mercado/preco";
import { instrucaoComprarCurso, instrucaoComprarItem, TESOURO_DO_PROGRAMA } from "../lib/mercado/programa";
import { verificarPrograma } from "../lib/mercado/verificar";

const url = process.argv[2] ?? "http://127.0.0.1:8899";
const programa = process.argv[3] ?? "9kNZtQXrRFap2qQa7Y4Ra2ML8tagkjG1yUTM9M1AFg2V";
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
const lamportsDe = async (end: string) => Math.round((await saldoSol(url, end).catch(() => 0)) * LAMPORTS);

async function confirmada(sig: string) {
  for (let i = 0; i < 60; i++) {
    const tx = await buscarTransacao(url, sig).catch(() => null);
    if (tx) return tx;
    await espera(500);
  }
  throw new Error(`a transação ${sig} não apareceu`);
}

async function main() {
  for (let i = 0; ; i++) {   // espera a rede local subir
    try { await rpc(url, "getHealth"); break; } catch (e) { if (i > 60) throw e; await espera(1_000); }
  }
  const comprador = novaChave(), autor = novaChave();
  await pedirAirdrop(url, comprador.endereco, 5);
  for (let i = 0; i < 60 && (await saldoSol(url, comprador.endereco)) < 1; i++) await espera(500);
  console.log("comprador", comprador.endereco, "· autor", autor.endereco, "· tesouro", TESOURO_DO_PROGRAMA, "· programa", programa);

  // 1. curso: US$ 10 a US$ 80/SOL = 0,125 SOL
  const total = usdEmLamports(10, 80), { autor: lAutor, zaeon: lZaeon } = dividir(total);
  const idCurso = randomBytes(12).toString("hex");
  const tesAntes = await lamportsDe(TESOURO_DO_PROGRAMA);
  const sig1 = await enviar(url, comprador.semente, [instrucaoComprarCurso({ programa, comprador: comprador.endereco, autor: autor.endereco, tesouro: TESOURO_DO_PROGRAMA, compraId: idCurso, total })]);
  const tx1 = await confirmada(sig1);
  const v1 = verificarPrograma(tx1, { programa, pagador: comprador.endereco, autor: autor.endereco, tesouro: TESOURO_DO_PROGRAMA, lamportsAutor: lAutor, lamportsZaeon: lZaeon, compraId: idCurso, tipo: "curso" });
  const recAutor = await lamportsDe(autor.endereco), recTes = (await lamportsDe(TESOURO_DO_PROGRAMA)) - tesAntes;
  console.log(`curso: ${sig1}\n  conferência do servidor: ${v1} · autor recebeu ${recAutor} (esperado ${lAutor}) · tesouro ${recTes} (esperado ${lZaeon})`);

  // 2. item: US$ 20 a US$ 80/SOL = 0,25 SOL, tudo pro tesouro
  const totalItem = usdEmLamports(20, 80), idItem = randomBytes(12).toString("hex");
  const tes2 = await lamportsDe(TESOURO_DO_PROGRAMA);
  const sig2 = await enviar(url, comprador.semente, [instrucaoComprarItem({ programa, comprador: comprador.endereco, tesouro: TESOURO_DO_PROGRAMA, compraId: idItem, total: totalItem })]);
  const tx2 = await confirmada(sig2);
  const v2 = verificarPrograma(tx2, { programa, pagador: comprador.endereco, autor: TESOURO_DO_PROGRAMA, tesouro: TESOURO_DO_PROGRAMA, lamportsAutor: 0n, lamportsZaeon: totalItem, compraId: idItem, tipo: "item" });
  console.log(`item:  ${sig2}\n  conferência do servidor: ${v2} · tesouro recebeu ${(await lamportsDe(TESOURO_DO_PROGRAMA)) - tes2} (esperado ${totalItem})`);

  // 3. a mesma compra de novo
  let segunda = "passou (ERRADO)";
  try { await enviar(url, comprador.semente, [instrucaoComprarCurso({ programa, comprador: comprador.endereco, autor: autor.endereco, tesouro: TESOURO_DO_PROGRAMA, compraId: idCurso, total })]); }
  catch (e) { segunda = `recusada ✓ (${String((e as Error).message).slice(0, 90)})`; }
  console.log("mesma compra de novo:", segunda);

  const ok = v1 === "ok" && v2 === "ok" && BigInt(recAutor) === lAutor && BigInt(recTes) === lZaeon && segunda.startsWith("recusada");
  console.log(ok ? "\nPROVA LOCAL OK" : "\nPROVA LOCAL FALHOU");
  process.exit(ok ? 0 : 1);
}

main().catch((e) => { console.error(e); process.exit(1); });
