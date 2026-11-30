/** POST /api/mercado/checkout/[id]/pagar — a carteira Zaeon assina e envia o pagamento (devnet). → { assinatura } */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/prisma";
import { guard } from "@/src/lib/ratelimit";
import { studioUid } from "@/lib/studio/auth";
const isObjectId = (s: string) => /^[a-f0-9]{24}$/i.test(s);
import { exigirMercado } from "@/lib/mercado/flags";
import { pagarComZaeon, type DbCompra } from "@/lib/mercado/compra";
import { depsCheckoutReais } from "@/lib/mercado/rede";

const MSG = {
  nao_existe: ["Checkout não encontrado.", 404],
  nao_e_zaeon: ["Este checkout é de outra carteira.", 409],
  saldo: ["Sua carteira Zaeon está sem SOL de teste. Abra a carteira de novo para abastecer, ou pague com a Phantom.", 402],
  rede: ["A devnet não respondeu agora. Se o pagamento saiu, ele aparece em instantes — tente de novo.", 503],
  ja_comprado: ["Você já tem este curso.", 409],
  expirado: ["A cotação deste checkout venceu (10 min). Abra o checkout de novo.", 410],
} as const;

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const off = exigirMercado(); if (off) return off;
  const uid = await studioUid();
  if (!uid) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isObjectId(params.id)) return NextResponse.json({ error: "id inválido" }, { status: 400 });
  const rl = await guard(req, "mercado-pagar", "ai-light");
  if (!rl.ok) return rl.response;
  let r: Awaited<ReturnType<typeof pagarComZaeon>>;
  try {
    r = await pagarComZaeon(prisma as unknown as DbCompra, { userId: uid, compraId: params.id }, await depsCheckoutReais());
  } catch {
    r = { ok: false, code: "rede" };
  }
  if (r.ok) return NextResponse.json({ assinatura: r.assinatura });
  const [error, status] = MSG[r.code];
  return NextResponse.json({ error, code: r.code }, { status });
}
