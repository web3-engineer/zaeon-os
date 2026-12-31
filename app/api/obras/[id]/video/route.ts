/**
 * POST /api/obras/[id]/video → o vídeo da obra (slides narrados com a Zaeon, lib/videodoc): { videoId } para o
 * PlayerVideoDoc, ou { motivo } quando não dá (sem texto livre, teto do dia, vídeo desligado no servidor).
 * Obra com DOI: o vídeo é o mesmo para todo mundo, então quem pede depois já o encontra pronto.
 */
import { NextResponse } from "next/server";
import { capituloDe, documentoDaObra, textoParaGerar } from "@/lib/obras/estudar";
import { entrar, erro, ID_OBRA } from "@/lib/obras/route-auth";
import { obrasDb } from "@/lib/obras/server";
import { garantirVideo, videoDocOn } from "@/lib/videodoc/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const a = await entrar(req, "obras-video");
  if ("response" in a) return a.response;
  if (!ID_OBRA.test(params.id)) return erro(400, "Inválido.");
  if (!videoDocOn()) return NextResponse.json({ motivo: "desligado" }, { status: 409 });
  try {
    const { store } = await obrasDb();
    const obra = await store.lerObra(params.id);
    if (!obra) return erro(404, "Obra não encontrada.");
    // { capitulo: n } = o vídeo daquele capítulo; sem ele, o da obra inteira (um panorama de todos os capítulos)
    const capitulo = capituloDe((await req.json().catch(() => ({})))?.capitulo);
    const doc = documentoDaObra(obra);
    const t = capitulo === null ? null : await textoParaGerar(obra, a.userId, capitulo);
    if (capitulo !== null && !t) return NextResponse.json({ motivo: "sem_fonte" }, { status: 409 });
    const r = await garantirVideo({
      userId: a.userId, blueprintId: "", documento: t ? { ...doc, titulo: t.titulo } : doc, parte: capitulo === null ? "#obra" : `#c${capitulo}`,
      texto: async () => (await textoParaGerar(obra, a.userId, capitulo))?.texto ?? null,
    });
    return NextResponse.json(r, { status: "motivo" in r ? 409 : 200 });
  } catch { return erro(503, "O vídeo não pôde começar agora. Tente de novo em instantes."); }
}
