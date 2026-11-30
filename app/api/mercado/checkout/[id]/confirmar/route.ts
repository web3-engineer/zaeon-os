/** POST /api/mercado/checkout/[id]/confirmar { assinatura } — o servidor lê a transação na devnet e libera o curso. */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/prisma";
import { guard } from "@/src/lib/ratelimit";
import { studioUid } from "@/lib/studio/auth";
const isObjectId = (s: string) => /^[a-f0-9]{24}$/i.test(s);
import { exigirMercado } from "@/lib/mercado/flags";
import { confirmarCompra, type DbCompra } from "@/lib/mercado/compra";
import { buscarNaDevnet } from "@/lib/mercado/rede";
import { linkExplorer } from "@/lib/cyber/carteira";

const SIG = /^[1-9A-HJ-NP-Za-km-z]{64,90}$/;
const MSG: Record<string, [string, number]> = {
  nao_existe: ["Checkout não encontrado.", 404],
  nao_encontrada: ["Ainda não achei esse pagamento na devnet. Se a sua carteira está na mainnet, mude para a devnet.", 422],
  falhou_na_rede: ["A transação falhou na rede.", 422],
  pagador_errado: ["Essa transação foi paga por outra carteira.", 422],
  valor_errado: ["O valor pago não confere com o checkout.", 422],
  memo_errado: ["Essa transação é de outra compra.", 422],
  recibo_errado: ["O recibo dessa transação é de outra compra.", 422],
  assinatura_usada: ["Essa transação já foi usada em outra compra.", 409],
  ja_comprado: ["Você já tem este curso.", 409],
};

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const off = exigirMercado(); if (off) return off;
  const uid = await studioUid();
  if (!uid) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isObjectId(params.id)) return NextResponse.json({ error: "id inválido" }, { status: 400 });
  const rl = await guard(req, "mercado-confirmar", "ai-light");
  if (!rl.ok) return rl.response;
  const b = (await req.json().catch(() => ({}))) as { assinatura?: unknown };
  const assinatura = typeof b.assinatura === "string" && SIG.test(b.assinatura) ? b.assinatura : null;
  if (!assinatura) return NextResponse.json({ error: "Assinatura inválida." }, { status: 400 });
  const r = await confirmarCompra(prisma as unknown as DbCompra, { userId: uid, compraId: params.id, assinatura }, { buscar: buscarNaDevnet }).catch(() => null);
  if (!r) return NextResponse.json({ error: "A devnet não respondeu agora — tente de novo.", code: "rede" }, { status: 503 });
  if (r.ok) return NextResponse.json({ status: r.status, explorer: linkExplorer(assinatura, "tx", "devnet") });
  const [error, status] = MSG[r.code] ?? ["Erro.", 400];
  return NextResponse.json({ error, code: r.code }, { status });
}
