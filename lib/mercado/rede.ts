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
