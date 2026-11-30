/**
 * components/mercado/phantom.ts — a carteira do navegador (Phantom) SEM SDK: conectar e assinar+enviar a MENSAGEM que o
 * servidor montou (lib/solana/devnetTx). A Phantom precisa estar na devnet (Configurações → modo testnet).
 */
type Provedor = {
  isPhantom?: boolean;
  connect(): Promise<{ publicKey?: { toString(): string } } | void>;
  publicKey?: { toString(): string } | null;
  request(a: { method: string; params?: unknown }): Promise<unknown>;
};
type Janela = Window & { phantom?: { solana?: Provedor }; solana?: Provedor };

export function provedorSolana(): Provedor | null {
  if (typeof window === "undefined") return null;
  const w = window as Janela;
  return w.phantom?.solana ?? (w.solana?.isPhantom ? w.solana : null) ?? null;
}

export async function conectar(p: Provedor): Promise<string | null> {
  const r = await p.connect();
  const pk = (r && "publicKey" in r ? r.publicKey : null) ?? p.publicKey;
  return pk?.toString() ?? null;
}

/** assina e envia a mensagem (base58) — devolve a assinatura da transação */
export async function assinarEEnviar(p: Provedor, mensagem: string): Promise<string> {
  const r = (await p.request({ method: "signAndSendTransaction", params: { message: mensagem } })) as { signature?: string } | string;
  const sig = typeof r === "string" ? r : r?.signature;
  if (!sig) throw new Error("A carteira não devolveu a assinatura.");
  return sig;
}
