/** lib/mercado/rede.ts — o RPC da devnet (Helius se houver chave, senão o público) e os efeitos reais da carteira. Só servidor. */
import { heliusRpcUrl } from "@/lib/solana/config";
import { RPC_DEVNET, enviar, pedirAirdrop, saldoSol, buscarTransacao } from "@/lib/solana/devnetTx";
import { decryptToken, encryptToken } from "@/lib/projects/crypto";
import { tesouro, type DepsCarteira } from "./carteira";

export const rpcDevnet = (): string => (process.env.HELIUS_API_KEY ? heliusRpcUrl("devnet") : RPC_DEVNET);

export function depsCarteiraReais(): DepsCarteira {
  const url = rpcDevnet();
  return {
    enviar: (semente, ins) => enviar(url, semente, ins),
    airdrop: (endereco, sol) => pedirAirdrop(url, endereco, sol),
    saldo: (endereco) => saldoSol(url, endereco),
    tesouro: tesouro(),
    cifrar: encryptToken,
    decifrar: decryptToken,
  };
}

export const buscarNaDevnet = (assinatura: string) => buscarTransacao(rpcDevnet(), assinatura);

/** o que o checkout precisa de verdade: cotação, carteiras Zaeon (pagador e autor), tesouro, blockhash, semente */
export async function depsCheckoutReais() {
  const [{ prisma }, { cotarSol }, { garantirCarteira, enderecoDaCarteira, sementeDaCarteira }, { rpc, transacaoAssinada }] = await Promise.all([
    import("@/src/lib/prisma"), import("@/lib/solana/cotacao"), import("./carteira"), import("@/lib/solana/devnetTx"),
  ]);
  const db = prisma as unknown as import("./carteira").DbCarteira;
  const url = rpcDevnet();
  const t = tesouro();
  return {
    tesouro: t?.endereco ?? null,
    cotar: async () => (await import("./preco")).cotacaoUsavel(await cotarSol()),
    carteiraDe: (userId: string) => garantirCarteira(db, userId, depsCarteiraReais()),
    enderecoDe: (userId: string) => enderecoDaCarteira(db, userId, depsCarteiraReais()),
    blockhash: async () => (await rpc<{ value: { blockhash: string } }>(url, "getLatestBlockhash", [{ commitment: "confirmed" }])).value.blockhash,
    semente: async (userId: string) => {
      const c = await db.cofre.findUnique({ where: { userId } });
      if (!c) throw new Error("sem carteira");
      return sementeDaCarteira(c, decryptToken);
    },
    /** assina ANTES de enviar: a assinatura já existe (e vai pro banco) antes da transação sair */
    preparar: async (semente: Uint8Array, ins: readonly import("@/lib/solana/devnetTx").Instrucao[]) => {
      const { value } = await rpc<{ value: { blockhash: string } }>(url, "getLatestBlockhash", [{ commitment: "confirmed" }]);
      const tx = transacaoAssinada(semente, value.blockhash, ins);
      return { assinatura: tx.assinatura, transmitir: async () => { await rpc<string>(url, "sendTransaction", [tx.base64, { encoding: "base64", preflightCommitment: "confirmed" }]); } };
    },
    buscar: buscarNaDevnet,
    itemPago: async (id: string) => (await import("./catalogoServidor")).itemPagoNoServidor(id),
    /** o programa zaeon_mercado publicado; vazio → o checkout usa System + memo */
    programa: (await import("./programa")).programaId(),
  };
}
