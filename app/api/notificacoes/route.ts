/**
 * /api/notificacoes — as notificações do Perfil (#914): amizades, convites do Escritório, de board e da sala nova,
 * numa lista só. Regras em lib/notificacoes/central.ts; leitura das tabelas em lib/notificacoes/server.ts.
 *   GET                           → { itens, contador, sino: { vistoEm, limpoAte } }
 *   POST { acao: "visto" }        → abriu a lista: o selo passa a contar só os pendentes e o que chegar depois.
 *   POST { acao: "limpar" }       → tira da lista o que já foi respondido (pendentes ficam); também conta como visto.
 * O "visto" e o "Limpar" são o mesmo registro do sino do Escritório (CanalSino), sem tabela nova.
 * Aceitar / Recusar NÃO passam por aqui: cada tipo usa a rota que já tem (pedidoDeResposta).
 * Sem a flag do Escritório: esta rota vale para todo mundo logado; cada origem só entra com a sua parte ligada.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { prisma, sessaoUsuario } from "@/lib/canal/server";
import { acaoDoSino, estadoDoSino } from "@/lib/canal/sino";
import { carregarNotificacoes } from "@/lib/notificacoes/server";
import { contadorDeNotificacoes, montarNotificacoes } from "@/lib/notificacoes/central";

export async function GET(): Promise<NextResponse> {
  const u = await sessaoUsuario();
  if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { brutos, sino } = await carregarNotificacoes(u.id);
  const itens = montarNotificacoes(brutos, sino.limpoAte);
  return NextResponse.json({ itens, contador: contadorDeNotificacoes(itens, sino.vistoEm), sino }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request): Promise<NextResponse> {
  const u = await sessaoUsuario();
  if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const acao = acaoDoSino(body?.acao);
  if (!acao) return NextResponse.json({ error: "Ação inválida (visto ou limpar)." }, { status: 400 });
  const agora = new Date();
  const dados = acao === "limpar" ? { vistoEm: agora, limpoAte: agora } : { vistoEm: agora };
  const r = await prisma.canalSino.upsert({ where: { userId: u.id }, create: { userId: u.id, ...dados }, update: dados });
  return NextResponse.json({ ok: true, sino: estadoDoSino(r) });
}
