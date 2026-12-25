/**
 * POST /api/auth/app/codigo { desafio } → o código de uso único que leva a conta desta sessão para o app de computador
 * (lib/auth/appLogin.ts). Chamado pela página /entrar-no-app, no navegador do sistema, com a pessoa já dentro da conta.
 *   200 { ok: true, codigo }   — vale 60 s e uma troca
 *   400 { ok: false }          — desafio fora do formato
 *   401 { ok: false }          — sem sessão
 *   403 { ok: false }          — pedido vindo de outro site
 *   404                        — APP_LOGIN desligada
 *   429                        — mais de 5 pedidos por minuto
 */
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/src/lib/auth";
import { clientPromise } from "@/src/lib/db";
import { guard } from "@/src/lib/ratelimit";
import { appLoginLigado, colecaoApp, criarCodigo, desafioValido } from "@/lib/auth/appLogin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** o navegador manda `Origin` em todo POST: se veio e não é o nosso endereço, o pedido nasceu em outro site */
function deOutroSite(req: Request): boolean {
  const origem = req.headers.get("origin");
  if (!origem) return false;
  const nosso = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try { return new URL(origem).host !== nosso; } catch { return true; }
}

export async function POST(req: Request) {
  if (!appLoginLigado()) return new NextResponse(null, { status: 404 });
  if (deOutroSite(req)) return NextResponse.json({ ok: false }, { status: 403 });
  const session = await getServerSession(authOptions);
  const email = session?.user?.email;
  if (!email) return NextResponse.json({ ok: false }, { status: 401 });
  const rl = await guard(req, "app-codigo", "login-app");
  if (!rl.ok) return rl.response;

  const body = await req.json().catch(() => ({} as Record<string, unknown>));
  if (!desafioValido(body?.desafio)) return NextResponse.json({ ok: false }, { status: 400 });
  try {
    const u = await (await clientPromise).db().collection("users").findOne({ email }, { projection: { _id: 1 } });
    const codigo = u ? await criarCodigo(await colecaoApp(), u._id.toString(), body.desafio) : null;
    if (!codigo) return NextResponse.json({ ok: false }, { status: 401 });
    return NextResponse.json({ ok: true, codigo }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.warn("[auth/app/codigo] falhou:", e instanceof Error ? e.message : e);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
