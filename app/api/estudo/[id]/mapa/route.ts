import { NextResponse } from "next/server";
import { lerDadosDoMapa, prismaDb } from "@/lib/estudo/server";
import { camposDoGerador } from "@/lib/estudo/gerador/campos";
import { entrarNoEstudo, naoExiste } from "@/lib/estudo/rota";
import { feitasNoEstudo, lerMapa, type ProgressoDb } from "@/lib/estudo/progressoAlunoServer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/estudo/[id]/mapa — o que a vista "Mapa vivo" precisa, e só isso: título e árvore, as lições que EU fiz e,
 * de cada arquivo, o nó, o autor e a data (sem conteúdo: um estudo com muitos arquivos grandes não pesa no mapa).
 */
export async function GET(req: Request, { params }: { params: { id: string } }) {
  const a = await entrarNoEstudo(req, "mapa"); if ("response" in a) return a.response;
  const db = await prismaDb();
  const r = await lerDadosDoMapa(db, params.id, a.userId);
  if (!r) return naoExiste();
  const feitas = feitasNoEstudo(await lerMapa(db as unknown as ProgressoDb, a.userId), params.id, r.estudo.arvore);
  return NextResponse.json({ estudo: { titulo: r.estudo.titulo, arvore: r.estudo.arvore, ...camposDoGerador(r.estudo) }, arquivos: r.arquivos, eu: a.userId, feitas });
}
