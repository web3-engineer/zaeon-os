/**
 * POST /api/mercado/checkout { slug | item, carteira: "zaeon" | "externa", endereco? } — abre o checkout na devnet: um
 *   curso de AUTOR (slug) ou um item do catálogo pago (item = id; o preço é do servidor, lib/mercado/catalogoPago).
 *   201 { compraId, usd, sol, lamports, expiraEm, mensagem? } (mensagem = o que a Phantom/Solflare assina)
 *   404 curso não existe · 409 ja_comprado / proprio · 400 endereco_invalido · 503 sem cotação / sem tesouro.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/prisma";
import { guard } from "@/src/lib/ratelimit";
import { studioUid } from "@/lib/studio/auth";
import { exigirMercado } from "@/lib/mercado/flags";
import { abrirCheckout, type DbCompra } from "@/lib/mercado/compra";
import { depsCheckoutReais } from "@/lib/mercado/rede";

const SLUG = /^[a-z0-9-]{1,80}$/;
const ITEM = /^[a-z0-9:_-]{1,120}$/i;
const MSG_CHECKOUT = {
  nao_existe: "Esse item não está à venda.",
  ja_comprado: "Você já tem este item.",
  proprio: "Esse curso é seu.",
  sem_cotacao: "A cotação do SOL está indisponível agora — tente de novo em instantes.",
  endereco_invalido: "Endereço de carteira inválido.",
  sem_tesouro: "O marketplace ainda não tem a carteira de recebimento configurada.",
  tesouro_diferente: "A carteira de recebimento não é a do programa do marketplace — avise o suporte.",
} as const;
const STATUS = { nao_existe: 404, ja_comprado: 409, proprio: 409, sem_cotacao: 503, endereco_invalido: 400, tesouro_diferente: 503 } as const;

export async function POST(req: Request) {
  const off = exigirMercado(); if (off) return off;
  const uid = await studioUid();
  if (!uid) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const rl = await guard(req, "mercado-checkout", "ai-light");
  if (!rl.ok) return rl.response;
  const b = (await req.json().catch(() => ({}))) as { slug?: unknown; item?: unknown; carteira?: unknown; endereco?: unknown };
  const slug = typeof b.slug === "string" && SLUG.test(b.slug) ? b.slug : null;
  const item = !slug && typeof b.item === "string" && ITEM.test(b.item) ? b.item : null;
  const carteira = b.carteira === "externa" ? "externa" : b.carteira === "zaeon" ? "zaeon" : null;
  if ((!slug && !item) || !carteira) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  const deps = await depsCheckoutReais().catch(() => null);
  if (!deps) return NextResponse.json({ error: "A devnet ou o banco não responderam agora — tente de novo.", code: "rede" }, { status: 503 });
  if (!deps.tesouro) return NextResponse.json({ error: MSG_CHECKOUT.sem_tesouro, code: "sem_tesouro" }, { status: 503 });
  const r = await abrirCheckout(prisma as unknown as DbCompra, {
    userId: uid, ...(slug ? { slug } : { itemId: item! }), carteira, ...(carteira === "externa" ? { enderecoExterno: typeof b.endereco === "string" ? b.endereco : "" } : {}),
  }, { ...deps, tesouro: deps.tesouro }).catch(() => null);
  if (!r) return NextResponse.json({ error: "A devnet ou o banco não responderam agora — tente de novo.", code: "rede" }, { status: 503 });
  if (r.ok) { const { ok: _ok, ...corpo } = r; return NextResponse.json(corpo, { status: 201 }); }
  return NextResponse.json({ error: MSG_CHECKOUT[r.code], code: r.code }, { status: STATUS[r.code] });
}
