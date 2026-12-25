/**
 * POST /api/estudo/[id]/progresso { licaoId, feito } → { ok, feitas } — #926: "Concluí este passo ✓" (ou desmarcar).
 * POST { licaoId, resultado } → { ok } — até que card foi, o tempo e as respostas (lib/estudo/resultado).
 * Grava na CONTA de quem pede (User.progressoEstudos); qualquer papel no estudo pode (o leitor também estuda).
 * Lição que não está na árvore = 400; sem papel = 404 (nunca revela que o estudo existe); outra origem = 403 (CSRF).
 */
import { NextResponse } from "next/server";
import { prismaDb, type EstudoDb } from "@/lib/estudo/server";
import { entrarNoEstudo, falhaEstudo, invalido, mesmaOrigem, semPermissao } from "@/lib/estudo/rota";
import { anotarResultado, marcarLicao, type ProgressoDb } from "@/lib/estudo/progressoAlunoServer";
import { licaoIdValido } from "@/lib/estudo/progressoAluno";
import { limparResultado } from "@/lib/estudo/resultado";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const a = await entrarNoEstudo(req, "progresso"); if ("response" in a) return a.response;
  if (!mesmaOrigem(req)) return semPermissao();
  const body = await req.json().catch(() => ({}));
  if (licaoIdValido(body?.licaoId) && body?.feito === undefined && body?.resultado !== undefined) {
    const resultado = limparResultado(body.resultado);
    if (!resultado) return invalido();
    const x = await anotarResultado((await prismaDb()) as EstudoDb & ProgressoDb, params.id, a.userId, body.licaoId, resultado);
    return x.ok ? NextResponse.json({ ok: true }) : falhaEstudo(x.motivo);
  }
  if (!licaoIdValido(body?.licaoId) || typeof body?.feito !== "boolean") return invalido();
  const r = await marcarLicao((await prismaDb()) as EstudoDb & ProgressoDb, params.id, a.userId, body.licaoId, body.feito);
  // Conselho (C6): lição feita pode abrir o próximo nível da árvore — flag desligada = não faz nada
  if (r.ok && body.feito) void import("@/lib/conselho/gatilhos").then((m) => m.conferirGatilhos(params.id)).catch(() => undefined);
  return r.ok ? NextResponse.json({ ok: true, feitas: r.feitas }) : falhaEstudo(r.motivo);
}
