/**
 * lib/mercado/carteira.ts — a CARTEIRA ZAEON na devnet (marketplace, 28/11/2026). É a mesma chave por pessoa do cofre
 * (`Cofre`, a semente cifrada com TOKEN_ENC_KEY; lib/solana/devnetTx assina, sem SDK): um jurado compra com zero setup.
 *   - criada no 1º uso;
 *   - abastecida UMA vez com 0,5 SOL de teste pelo TESOURO da plataforma (env ZAEON_TESOURO_SEMENTE, 🔒); sem tesouro,
 *     o faucet público da devnet (falhou → tenta de novo na próxima vez);
 *   - o tesouro deu ERRO: pode ter saído mesmo assim (timeout) — então NÃO cai no faucet e NÃO desmarca. Só manda de
 *     novo depois que aquela transação não pode mais cair (o blockhash vence em ~1 min; o prazo é 2) E a carteira
 *     continua com 0 SOL (sem saber o saldo, não arrisca);
 *   - a marcação `abastecidoEm` é CONDICIONAL e vem ANTES do envio: duas abas abertas não abastecem duas vezes.
 */
import { base58, deBase58, novaChave, publicaDe, LAMPORTS, type Instrucao } from "@/lib/solana/devnetTx";
import { CONFIG_COFRE_PADRAO } from "@/lib/cyber/cofre";

export const TOPUP_SOL = 0.5;
export const MEMO_ABASTECER = "zaeon:abastecer";
/** depois disso uma transação do tesouro que deu erro não pode mais cair (blockhash vencido) */
export const PRAZO_REABASTECER_MS = 120_000;

export type LinhaCarteira = { id: string; userId: string; endereco: string; sementeCifrada: string; abastecidoEm: Date | null };

export type DbCarteira = {
  cofre: {
    findUnique(a: { where: { userId: string } }): Promise<LinhaCarteira | null>;
    create(a: { data: Record<string, unknown> }): Promise<LinhaCarteira>;
    updateMany(a: { where: Record<string, unknown>; data: Record<string, unknown> }): Promise<{ count: number }>;
  };
};

export type DepsCarteira = {
  enviar: (semente: Uint8Array, ins: readonly Instrucao[]) => Promise<string>;
  airdrop: (endereco: string, sol: number) => Promise<string>;
  saldo: (endereco: string) => Promise<number>;
  tesouro: { semente: Uint8Array; endereco: string } | null;
  cifrar: (texto: string) => string;
  decifrar: (texto: string) => string;
};

/** o tesouro da plataforma (recebe os 10% e abastece as carteiras de teste); env inválido = sem tesouro */
export function tesouro(env: Record<string, string | undefined> = process.env): { semente: Uint8Array; endereco: string } | null {
  const s = env.ZAEON_TESOURO_SEMENTE?.trim();
  if (!s) return null;
  try {
    const semente = deBase58(s);
    if (semente.length !== 32) return null;
    return { semente, endereco: base58(publicaDe(semente)) };
  } catch {
    return null;
  }
}

async function linhaDe(db: DbCarteira, userId: string, deps: Pick<DepsCarteira, "cifrar">): Promise<LinhaCarteira> {
  const ja = await db.cofre.findUnique({ where: { userId } });
  if (ja) return ja;
  const k = novaChave();
  try {
    return await db.cofre.create({
      data: { userId, endereco: k.endereco, sementeCifrada: deps.cifrar(base58(k.semente)), rede: "devnet", config: CONFIG_COFRE_PADRAO, posicoes: {}, saldoRede: 0 },
    });
  } catch (e) {
    const outra = await db.cofre.findUnique({ where: { userId } });   // outra aba criou primeiro (userId é único)
    if (outra) return outra;
    throw e;
  }
}

export type CarteiraZaeon = { endereco: string; saldoSol: number; abastecida: "tesouro" | "airdrop" | "ja" | "falhou"; assinatura?: string };

export async function garantirCarteira(db: DbCarteira, userId: string, deps: DepsCarteira, agora = new Date()): Promise<CarteiraZaeon> {
  const c = await linhaDe(db, userId, deps);
  const antes = c.abastecidoEm;   // lido UMA vez: a marcação condicional compara com este valor
  let abastecida: CarteiraZaeon["abastecida"] = "ja";
  let assinatura: string | undefined;
  let saldoSol: number | null = null;
  let pode = !antes;
  if (antes && agora.getTime() - new Date(antes).getTime() > PRAZO_REABASTECER_MS) {
    saldoSol = await deps.saldo(c.endereco).catch(() => null);
    pode = saldoSol === 0;   // nada chegou e não chega mais → pode mandar de novo
  }
  if (pode && (await db.cofre.updateMany({ where: { id: c.id, abastecidoEm: antes }, data: { abastecidoEm: agora } })).count) {
    if (deps.tesouro) {
      try {
        assinatura = await deps.enviar(deps.tesouro.semente, [
          { transferir: { para: c.endereco, lamports: BigInt(Math.round(TOPUP_SOL * LAMPORTS)) } },
          { memo: MEMO_ABASTECER },
        ]);
        abastecida = "tesouro";
      } catch {
        abastecida = "falhou";   // a marcação fica: depois do prazo, com 0 SOL, tenta de novo
      }
    } else {
      try {
        assinatura = await deps.airdrop(c.endereco, TOPUP_SOL);
        abastecida = "airdrop";
      } catch {
        await db.cofre.updateMany({ where: { id: c.id, abastecidoEm: agora }, data: { abastecidoEm: null } });   // o faucet não mandou nada
        abastecida = "falhou";
      }
    }
    saldoSol = null;
  }
  if (saldoSol === null) saldoSol = await deps.saldo(c.endereco).catch(() => 0);
  return { endereco: c.endereco, saldoSol, abastecida, ...(assinatura ? { assinatura } : {}) };
}

/** só o endereço (cria a carteira se faltar, SEM abastecer): a carteira do AUTOR que recebe no checkout de outra pessoa */
export async function enderecoDaCarteira(db: DbCarteira, userId: string, deps: Pick<DepsCarteira, "cifrar">): Promise<string> {
  return (await linhaDe(db, userId, deps)).endereco;
}

/** a semente (só servidor) — pra carteira Zaeon assinar a compra */
export const sementeDaCarteira = (c: Pick<LinhaCarteira, "sementeCifrada">, decifrar: (t: string) => string): Uint8Array => deBase58(decifrar(c.sementeCifrada));
