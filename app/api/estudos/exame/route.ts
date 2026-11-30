/**
 * /api/estudos/exame — começar o exame do Examiner pra PUBLICAR COM SELO (P4, lib/publicacao).
 *   GET ?workId=&pedido= → { trilha, elegivel, faltam } (o modal mostra antes do clique)
 *   POST { workId, pedidoSlug?, resumo?, nicho? } → 201 { canalId, exameId } — a conversa com o Examiner já tem a pergunta 1.
 *        404 trabalho de outra pessoa · 403 trilha não concluída { faltam, cursoId } · 409 pedido que não pode receber
 *        este estudo · 422 sem trilha / texto curto · 429 limite de exames em 24 h · 503 o modelo não preparou as perguntas.
 * Flag PUBLICAR_VERIFICADO (+ MENSAGENS + QUEST_PROVA). userId SEMPRE da sessão.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
import { NextResponse } from "next/server";
import { prisma, sessaoUsuario } from "@/lib/canal/server";
import { publicarPusher } from "@/lib/canal/realtime";
import { exigirPublicacao } from "@/lib/publicacao/flags";
import { genReal } from "@/lib/publicacao/exame";
import { guard } from "@/src/lib/ratelimit";
import { MSG, estadoDaPublicacao, iniciarExame, type DbExame } from "@/lib/publicacao/server";

const OID = /^[a-f0-9]{24}$/i;
const SLUG = /^[a-z0-9-]{1,60}$/;

export async function GET(req: Request) {
  const off = exigirPublicacao(); if (off) return off;
  const u = await sessaoUsuario();
  if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const q = new URL(req.url).searchParams;
  const workId = q.get("workId") ?? "";
  if (!OID.test(workId)) return NextResponse.json({ error: "workId inválido" }, { status: 400 });
  const pedido = q.get("pedido");
  const r = await estadoDaPublicacao(prisma as unknown as DbExame, u.id, workId, pedido && SLUG.test(pedido) ? pedido : undefined);
  if (!r) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(r);
}

export async function POST(req: Request) {
  const off = exigirPublicacao(); if (off) return off;
  const u = await sessaoUsuario();
  if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const rl = await guard(req, "estudos-exame", "ai-light");
  if (!rl.ok) return rl.response;
  const body = (await req.json().catch(() => ({}))) as { workId?: unknown; pedidoSlug?: unknown; resumo?: unknown; nicho?: unknown };
  const workId = typeof body.workId === "string" ? body.workId : "";
  if (!OID.test(workId)) return NextResponse.json({ error: "workId inválido" }, { status: 400 });
  const pedidoSlug = typeof body.pedidoSlug === "string" && SLUG.test(body.pedidoSlug) ? body.pedidoSlug : undefined;

  const resumo = typeof body.resumo === "string" ? body.resumo : undefined;
  const nicho = typeof body.nicho === "string" ? body.nicho : undefined;
  const r = await iniciarExame(prisma as unknown as DbExame, { userId: u.id, workId, pedidoSlug, resumo, nicho }, { gen: genReal, publicar: publicarPusher });
  if (r.ok) return NextResponse.json({ canalId: r.canalId, exameId: r.exameId }, { status: 201 });
  switch (r.code) {
    case "nao_existe": return NextResponse.json({ error: "Not found" }, { status: 404 });
    case "nao_elegivel": return NextResponse.json({ error: "Conclua a trilha para publicar com selo.", faltam: r.faltam, cursoId: r.cursoId }, { status: 403 });
    case "sem_trilha": return NextResponse.json({ error: MSG.semTrilha }, { status: 422 });
    case "texto_curto": return NextResponse.json({ error: MSG.textoCurto }, { status: 422 });
    case "pedido_invalido": return NextResponse.json({ error: MSG.pedidoInvalido }, { status: 409 });
    case "limite": return NextResponse.json({ error: MSG.limite }, { status: 429 });
    case "llm": return NextResponse.json({ error: MSG.llm }, { status: 503 });
  }
}
