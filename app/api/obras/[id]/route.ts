/**
 * GET /api/obras/[id] → a obra e o que a PESSOA tem com ela: { obra, apoios: Ligacao[] } (as memórias dela que se
 * apoiam nesta obra, com o trecho e o estado). Ligada por padrão (MEMORIA_OBRAS=0 desliga).
 */
import { NextResponse } from "next/server";
import { entrar, erro, ID_OBRA } from "@/lib/obras/route-auth";
import { obrasDb } from "@/lib/obras/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const a = await entrar(req, "obras-ler");
  if ("response" in a) return a.response;
  if (!ID_OBRA.test(params.id)) return erro(400, "Inválido.");
  try {
    const { store } = await obrasDb();
    const obra = await store.lerObra(params.id);
    if (!obra) return erro(404, "Obra não encontrada.");
    const apoios = (await store.ligacoesDaPessoa(a.userId, { obraId: params.id })).map(({ userId: _u, ...resto }) => resto);
    return NextResponse.json({ obra, apoios });
  } catch { return erro(503, "A obra não respondeu agora. Tente de novo em instantes."); }
}
