/**
 * GET /api/obras/[id]/texto?de=0 → { total, de, paragrafos } — o texto da obra em parágrafos, para a leitura guiada
 * (a voz lê um parágrafo por vez). Vem em páginas de 60. 404 "sem_texto" quando a obra não tem cópia livre.
 */
import { NextResponse } from "next/server";
import { paragrafosDaObra } from "@/lib/obras/estudar";
import { entrar, erro, ID_OBRA } from "@/lib/obras/route-auth";
import { obrasDb } from "@/lib/obras/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;
const POR_VEZ = 60;

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const a = await entrar(req, "obras-texto");
  if ("response" in a) return a.response;
  if (!ID_OBRA.test(params.id)) return erro(400, "Inválido.");
  const de = Math.max(0, Math.floor(Number(new URL(req.url).searchParams.get("de")) || 0));
  try {
    const { store } = await obrasDb();
    const obra = await store.lerObra(params.id);
    if (!obra) return erro(404, "Obra não encontrada.");
    const todos = await paragrafosDaObra(obra, a.userId);
    if (!todos) return NextResponse.json({ error: "Esta obra não tem um texto livre que dê para ler em voz alta.", motivo: "sem_texto" }, { status: 404 });
    return NextResponse.json({ total: todos.length, de, paragrafos: todos.slice(de, de + POR_VEZ) });
  } catch { return erro(503, "O texto da obra não respondeu agora. Tente de novo em instantes."); }
}
