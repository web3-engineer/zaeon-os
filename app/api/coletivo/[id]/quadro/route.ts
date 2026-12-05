/**
 * GET /api/coletivo/[id]/quadro?nodeId= → { blocos, daTurma } — o quadro do tema (gerado pela IA na 1ª vez, cache por
 * tema) + o que a turma acrescentou. Só de tema que a pessoa já vê (escondido = 404: o quadro não adianta o que vem).
 * POST { nodeId, tipo: "nota"|"da-conversa", conteudo, largura } → acrescenta um bloco visível a toda a turma.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { entrarNoColetivo, falhaColetivo } from "@/lib/coletivo/rota";
import { acrescentarBloco, blocosDaSala, lerSala } from "@/lib/coletivo/server";
import { quadroDoTema, type DbQuadro } from "@/lib/coletivo/quadro";
import { dbColetivo, depsReais, genReal } from "@/lib/coletivo/reais";

type Ctx = { params: { id: string } };

export async function GET(req: Request, { params }: Ctx) {
  const e = await entrarNoColetivo(req, "quadro", "ai-heavy");
  if ("response" in e) return e.response;
  const nodeId = new URL(req.url).searchParams.get("nodeId") ?? "";
  const deps = depsReais();
  const sala = await lerSala(dbColetivo(), params.id, e.userId, deps);
  const tema = sala?.eu.temas.find((t) => t.id === nodeId);
  if (!sala || !tema) return falhaColetivo("not_found");
  const prereqs = tema.prereqs.map((p) => sala.eu.temas.find((t) => t.id === p)?.title ?? "").filter(Boolean);
  const db = dbColetivo();
  const [blocos, linhas] = await Promise.all([
    quadroDoTema(db as unknown as DbQuadro, { topicSlug: sala.topicSlug, nodeId, topico: sala.topico, tema: tema.title, resumo: tema.summary, prereqs }, genReal),
    blocosDaSala(db, sala.id, nodeId),
  ]);
  const nomes = new Map(sala.turma.map((p) => [p.id, p.nome]));
  return NextResponse.json({
    blocos: blocos ?? [],
    gerado: !!blocos,
    daTurma: linhas.map((b) => ({ id: b.id, tipo: b.tipo, conteudo: b.conteudo, largura: b.largura, autor: nomes.get(b.autorId) ?? "Alguém", meu: b.autorId === e.userId, criadoEm: b.createdAt })),
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request, { params }: Ctx) {
  const e = await entrarNoColetivo(req, "bloco");
  if ("response" in e) return e.response;
  const body = await req.json().catch(() => ({}));
  const r = await acrescentarBloco(dbColetivo(), { salaId: params.id, userId: e.userId, nodeId: body?.nodeId, tipo: body?.tipo, conteudo: body?.conteudo, largura: Number(body?.largura) });
  return r.ok ? NextResponse.json({ ok: true, id: r.id }, { status: 201 }) : falhaColetivo(r.reason);
}
