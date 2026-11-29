/**
 * /api/studio/forja/prova — a prova de um módulo de curso-TRILHA, corrigida no SERVIDOR (P3, lib/quest).
 *   POST { cursoId, noId, respostas } → { resultado: { acertos, total, aprovado, porQuestao }, aprovados, completou }
 *        401 anônimo · 404 flag desligada / não é trilha / módulo inexistente · 429 mais de 5 tentativas em 24 h.
 *   GET ?cursoId= → { aprovados, total, completo } (o que a tela mostra e o que o Examiner (P4) lê).
 * userId SEMPRE da sessão. O gabarito fica no JSON do curso, aqui no servidor; a resposta só diz certa/errada e a
 * explicação da opção escolhida.
 */
import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/prisma";
import { guard } from "@/src/lib/ratelimit";
import { studioUid } from "@/lib/studio/auth";
import { resolverEsqueleto } from "@/lib/forja/esqueletoResolver";
import { conteudoCuradoDoCurso } from "@/lib/forja/conteudoCurado";
import { exigirQuest } from "@/lib/quest/flags";
import { corrigirProva } from "@/lib/quest/prova";
import { ERRO_LIMITE, aprovadosDe, registrarTentativa, type DbQuest } from "@/lib/quest/server";
import { mercadoCompleto } from "@/lib/mercado/flags";
import type { LicaoCurada } from "@/lib/forja/licaoCurada";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Trilha = { esq: { id: string; titulo: string }; licoesPorNo: Record<string, LicaoCurada> };

function trilha(cursoId: unknown): Trilha | null {
  if (typeof cursoId !== "string" || cursoId.length > 200) return null;
  const esq = resolverEsqueleto(cursoId.trim());
  if (!esq?.quest) return null;
  const curado = conteudoCuradoDoCurso(esq);
  return curado ? { esq, licoesPorNo: curado.licoesPorNo } : null;
}

/** marketplace na devnet: o curso de AUTOR comprado ("autor:<id>") é corrigido do mesmo jeito; quem não comprou não faz */
async function trilhaOuCursoComprado(cursoId: unknown, userId: string): Promise<Trilha | NextResponse | null> {
  if (typeof cursoId === "string" && cursoId.startsWith("autor:")) {
    if (!mercadoCompleto()) return null;
    const { licoesDoCursoComprado } = await import("@/lib/mercado/provaAutor");
    const r = await licoesDoCursoComprado(prisma as never, userId, cursoId);
    if (r.ok) return { esq: { id: r.cursoId, titulo: r.titulo }, licoesPorNo: r.licoesPorNo };
    if (r.code === "nao_comprado") return NextResponse.json({ error: "Compre o curso para fazer a prova.", code: r.code }, { status: 403 });
    if (r.code === "autor") return NextResponse.json({ error: "O autor não faz a prova do próprio curso.", code: r.code }, { status: 403 });
    return null;
  }
  const t = trilha(cursoId);
  // catálogo pago (marketplace ligado): a trilha da Zaeon é comprada na devnet antes da prova
  if (t && mercadoCompleto()) {
    const { trilhaLiberada } = await import("@/lib/mercado/provaAutor");
    if (!(await trilhaLiberada(prisma as never, userId, t.esq.id))) return NextResponse.json({ error: "Compre a trilha no Marketplace (devnet) para fazer a prova.", code: "nao_comprado" }, { status: 403 });
  }
  return t;
}

export async function POST(req: Request) {
  const off = exigirQuest(); if (off) return off;
  const userId = await studioUid();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const rl = await guard(req, "quest-prova", "ai-light");
  if (!rl.ok) return rl.response;
  const body = (await req.json().catch(() => ({}))) as { cursoId?: unknown; noId?: unknown; respostas?: unknown };
  const t = await trilhaOuCursoComprado(body.cursoId, userId);
  if (t instanceof NextResponse) return t;
  const noId = typeof body.noId === "string" ? body.noId : "";
  const licao = t?.licoesPorNo[noId];
  if (!t || !licao) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const resultado = corrigirProva(licao, body.respostas);
  const r = await registrarTentativa(prisma as unknown as DbQuest, {
    userId, cursoId: t.esq.id, noId, titulo: t.esq.titulo, resultado, nos: Object.keys(t.licoesPorNo),
  });
  if (!r.ok) return NextResponse.json({ error: ERRO_LIMITE }, { status: 429 });
  return NextResponse.json({ resultado, aprovados: r.aprovados, completou: r.completou });
}

export async function GET(req: Request) {
  const off = exigirQuest(); if (off) return off;
  const userId = await studioUid();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const t = await trilhaOuCursoComprado(new URL(req.url).searchParams.get("cursoId"), userId);
  if (t instanceof NextResponse) return t;
  if (!t) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const nos = Object.keys(t.licoesPorNo);
  const feitos = await aprovadosDe(prisma as unknown as DbQuest, userId, t.esq.id);
  const aprovados = nos.filter((n) => feitos.has(n));
  return NextResponse.json({ aprovados, total: nos.length, completo: aprovados.length === nos.length });
}
