/**
 * POST /api/obras/[id]/podcast → o podcast (duas vozes) sobre a obra. Cria o artefato do Studio e gera em segundo
 * plano; a tela acompanha em /api/studio/[artefato] e toca /api/studio/[artefato]/file. Um por pessoa e por obra:
 * pedir de novo devolve o que já existe (pronto ou em curso), a não ser com { de_novo: true }.
 */
import { NextResponse } from "next/server";
import { skinDaVitrine } from "@/lib/estudos/skinVitrine";
import { chaveNoEstudio, textoDaObra } from "@/lib/obras/estudar";
import { entrar, erro, ID_OBRA } from "@/lib/obras/route-auth";
import { obrasDb } from "@/lib/obras/server";
import { runPodcastGeneration } from "@/lib/studio/podcast-pipeline";
import { prisma } from "@/src/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;
/** o roteiro lê até aqui (o mesmo teto do podcast de estudo) */
const MAX_TEXTO = 30_000;
const PARADO_MS = 30 * 60_000;

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const a = await entrar(req, "obras-podcast");
  if ("response" in a) return a.response;
  if (!ID_OBRA.test(params.id)) return erro(400, "Inválido.");
  const corpo = await req.json().catch(() => ({}));
  try {
    const { store } = await obrasDb();
    const obra = await store.lerObra(params.id);
    if (!obra) return erro(404, "Obra não encontrada.");
    const chave = chaveNoEstudio(params.id);
    if (corpo?.de_novo !== true) {
      const ja = await prisma.studioArtifact.findFirst({ where: { ownerId: a.userId, kind: "podcast", sourceIds: { has: chave }, status: { in: ["done", "queued", "running"] } }, orderBy: { createdAt: "desc" } });
      const vivo = ja && (ja.status === "done" || Date.now() - new Date(ja.updatedAt ?? ja.createdAt).getTime() < PARADO_MS);
      if (ja && vivo) return NextResponse.json({ id: ja.id, status: ja.status });
    }
    const art = await prisma.studioArtifact.create({
      data: { ownerId: a.userId, sourceIds: [chave], kind: "podcast", skin: skinDaVitrine({ kind: "podcast", titulo: obra.titulo }), status: "queued", title: `Podcast: ${obra.titulo}`.slice(0, 200), meta: { obraId: params.id } },
    });
    // em segundo plano: o texto (um PDF pode demorar) e depois o roteiro e as vozes
    void (async () => {
      const texto = await textoDaObra(obra, a.userId);
      if (!texto) { await prisma.studioArtifact.update({ where: { id: art.id }, data: { status: "error", error: "sem_texto" } }); return; }
      await runPodcastGeneration(art.id, `Obra: ${obra.titulo}${obra.autores.length ? `, de ${obra.autores.slice(0, 3).join(", ")}` : ""}\n\n${texto.slice(0, MAX_TEXTO)}`, {});
    })().catch((e) => console.warn("[obras/podcast]", e instanceof Error ? e.message : e));
    return NextResponse.json({ id: art.id, status: art.status });
  } catch { return erro(503, "O podcast não pôde começar agora. Tente de novo em instantes."); }
}
