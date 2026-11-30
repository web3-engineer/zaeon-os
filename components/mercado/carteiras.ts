/**
 * components/mercado/carteiras.ts — as OUTRAS carteiras do navegador (Solflare, Backpack…) pelo Wallet Standard, SEM SDK.
 * O protocolo é só de eventos na janela: o app avisa "wallet-standard:app-ready" (as carteiras já carregadas se
 * registram) e ouve "wallet-standard:register-wallet" (as que carregam depois). Cada carteira expõe "standard:connect"
 * e "solana:signAndSendTransaction", que recebe a TRANSAÇÃO em bytes — montada aqui da mensagem que o servidor fez
 * (lib/solana/devnetTx), com os espaços de assinatura zerados — e a rede ("solana:devnet").
 * A Phantom fica de fora: ela tem o caminho próprio, já testado (./phantom).
 */
import { base58, deBase58, compactU16 } from "@/lib/solana/base58";

const DEVNET = "solana:devnet";
type Conta = { address: string };
type CarteiraPadrao = {
  name: string;
  icon?: string;
  chains: readonly string[];
  features: Record<string, unknown>;
};
type Conectar = { connect(a?: unknown): Promise<{ accounts: readonly Conta[] }> };
type AssinarEnviar = { signAndSendTransaction(...a: { account: Conta; transaction: Uint8Array; chain: string }[]): Promise<readonly { signature: Uint8Array }[]> };

export type CarteiraNav = {
  nome: string;
  icone?: string;
  /** conecta e devolve o endereço (null se a carteira não deu nenhum) */
  conectar(): Promise<string | null>;
  /** assina e envia a mensagem (base58) na devnet — devolve a assinatura (base58) */
  assinarEEnviar(mensagem: string): Promise<string>;
};

/** a transação sem assinatura: compact-u16(nº de assinantes, o 1º byte do cabeçalho) + 64 zeros por assinante + a mensagem */
export function transacaoParaAssinar(mensagem: string): Uint8Array {
  const msg = deBase58(mensagem);
  const n = msg[0] ?? 0;
  const pre = compactU16(n);
  const tx = new Uint8Array(pre.length + 64 * n + msg.length);
  tx.set(pre, 0);
  tx.set(msg, pre.length + 64 * n);
  return tx;
}

const servePraCompra = (w: CarteiraPadrao) =>
  !/phantom/i.test(w.name) &&
  w.chains?.includes(DEVNET) &&
  typeof (w.features?.["standard:connect"] as Conectar | undefined)?.connect === "function" &&
  typeof (w.features?.["solana:signAndSendTransaction"] as AssinarEnviar | undefined)?.signAndSendTransaction === "function";

export function carteirasDoPadrao(ws: readonly CarteiraPadrao[]): CarteiraNav[] {
  return ws.filter(servePraCompra).map((w) => {
    let conta: Conta | null = null;
    return {
      nome: w.name,
      icone: w.icon,
      async conectar() {
        const { accounts } = await (w.features["standard:connect"] as Conectar).connect();
        conta = accounts[0] ?? null;
        return conta?.address ?? null;
      },
      async assinarEEnviar(mensagem: string) {
        if (!conta) throw new Error(`Conecte a ${w.name} primeiro.`);
        const [r] = await (w.features["solana:signAndSendTransaction"] as AssinarEnviar).signAndSendTransaction({ account: conta, transaction: transacaoParaAssinar(mensagem), chain: DEVNET });
        if (!r?.signature?.length) throw new Error("A carteira não devolveu a assinatura.");
        return base58(r.signature);
      },
    };
  });
}

/** as carteiras do padrão já na página (as que chegarem depois avisam por `aoMudar`); sem janela → nenhuma */
export function descobrirCarteiras(aoMudar?: (cs: CarteiraNav[]) => void, sinal?: AbortSignal): CarteiraNav[] {
  if (typeof window === "undefined") return [];
  const achadas: CarteiraPadrao[] = [];
  const api = {
    register: (...ws: CarteiraPadrao[]) => {
      for (const w of ws) if (!achadas.some((a) => a.name === w.name)) achadas.push(w);
      aoMudar?.(carteirasDoPadrao(achadas));
      return () => undefined;
    },
  };
  window.addEventListener("wallet-standard:register-wallet", (e) => {
    const cb = (e as CustomEvent).detail;
    if (typeof cb === "function") cb(api);
  }, { signal: sinal });
  window.dispatchEvent(new CustomEvent("wallet-standard:app-ready", { detail: api }));
  return carteirasDoPadrao(achadas);
}
