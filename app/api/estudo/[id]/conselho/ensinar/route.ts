import { NextResponse } from "next/server";
import { entrarNoEstudo, falhaEstudo, invalido, mesmaOrigem, naoExiste, semPermissao } from "@/lib/estudo/rota";
import { conselhoOn } from "@/lib/conselho/flag";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/estudo/[id]/conselho/ensinar { aceito: true } — o DONO aceita que o estudo CONCLUÍDO ensine a plataforma:
 * 1 a 3 Padrões gerais (sem nome, e-mail, telefone, link nem o título) vão para a referência do estudo. Uma vez.
 * Flag desligada = 404. Sem CONSELHO_TENANT_SISTEMA os Padrões estão desligados (409).
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  if (!conselhoOn()) return naoExiste();
  const a = await entrarNoEstudo(req, "conselho-ensinar", "ai-heavy"); if ("response" in a) return a.response;
  if (!mesmaOrigem(req)) return semPermissao();
  const body = await req.json().catch(() => ({}));
  if (body?.aceito !== true) return invalido();
  const [{ depsReais }, { ensinarPlataforma }] = await Promise.all([import("@/lib/conselho/deps.server"), import("@/lib/conselho/padroes")]);
  const d = await depsReais();
  const r = await ensinarPlataforma({ db: d.db, modelo: d.modelo, agora: d.agora, env: d.env }, params.id, a.userId);
  if (r.ok) return NextResponse.json(r);
  if (r.motivo === "desligado") return NextResponse.json({ error: "Os padrões da plataforma estão desligados." }, { status: 409 });
  if (r.motivo === "nao_concluido") return NextResponse.json({ error: "Só dá para ensinar a plataforma depois que o estudo for concluído." }, { status: 409 });
  if (r.motivo === "indisponivel") return NextResponse.json({ error: "Não deu para conferir os nomes agora. Tente de novo em instantes." }, { status: 503 });
  if (r.motivo === "ja") return NextResponse.json({ error: "Este estudo já ensinou a plataforma." }, { status: 409 });
  return falhaEstudo(r.motivo);
}
