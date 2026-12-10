import { NextResponse } from "next/server";
import { prismaDb } from "@/lib/estudo/server";
import { entrarNoGerador, falhaEstudo, invalido, mesmaOrigem, naoExiste, semPermissao } from "@/lib/estudo/rota";
import { validarProva } from "@/lib/estudo/tarefas/regras";
import {
  entregarTarefa, julgarPeloDono, largarTarefa, listarTarefas, pegarTarefa, tarefaPublica, type Resultado, type TarefasDb,
} from "@/lib/estudo/tarefas/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const dbTarefas = async () => (await prismaDb()) as unknown as TarefasDb;

/** GET /api/estudo/[id]/tarefas — as tarefas do projeto do grupo (nascem do esqueleto na 1ª leitura), meu papel e eu */
export async function GET(req: Request, { params }: { params: { id: string } }) {
  const a = await entrarNoGerador(req, "tarefas"); if ("response" in a) return a.response;
  const r = await listarTarefas(await dbTarefas(), params.id, a.userId);
  if (!r) return naoExiste();
  return NextResponse.json({ tarefas: r.tarefas.map(tarefaPublica), papel: r.papel, eu: a.userId, concluidoEm: r.concluidoEm });
}

/**
 * POST /api/estudo/[id]/tarefas { acao, tarefaId, prova?, decisao?, motivo? }
 *   pegar · largar · entregar (prova = { links: até 3, texto }; vai pro Fiscal) · julgar (só o dono do estudo: provada | recusada)
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const a = await entrarNoGerador(req, "tarefas-acao"); if ("response" in a) return a.response;
  if (!mesmaOrigem(req)) return semPermissao();
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const acao = body?.acao;
  const tarefaId = typeof body?.tarefaId === "string" ? body.tarefaId : "";
  if (!tarefaId) return invalido();
  const db = await dbTarefas();
  let r: Resultado;
  if (acao === "pegar") r = await pegarTarefa(db, params.id, tarefaId, a.userId);
  else if (acao === "largar") r = await largarTarefa(db, params.id, tarefaId, a.userId);
  else if (acao === "entregar") {
    const prova = validarProva(body?.prova);
    if (!prova) return NextResponse.json({ error: "Prova inválida: até 3 links públicos (http ou https) e um texto; sem link, escreva ao menos 20 caracteres." }, { status: 400 });
    r = await entregarTarefa(db, params.id, tarefaId, a.userId, prova);
    if (r.ok) await (await import("@/lib/queue/estudoFiscal")).enfileirarFiscal(r.tarefa.id, prova.em);
  } else if (acao === "julgar") {
    const decisao = body?.decisao;
    if (decisao !== "provada" && decisao !== "recusada") return invalido();
    r = await julgarPeloDono(db, params.id, tarefaId, a.userId, decisao, typeof body?.motivo === "string" ? body.motivo : "");
  } else return invalido();

  if (!r.ok) {
    if (r.motivo === "ocupada") return NextResponse.json({ error: "Alguém pegou esta tarefa antes." }, { status: 409 });
    if (r.motivo === "limite") return NextResponse.json({ error: "Você já tem 2 tarefas em andamento: entregue ou largue uma antes." }, { status: 409 });
    return falhaEstudo(r.motivo);
  }
  const [{ triggerSafe }, { canalDoEstudo }] = await Promise.all([import("@/lib/collab/realtime"), import("@/lib/estudo/gente")]);
  await triggerSafe(canalDoEstudo(params.id), "tarefas", { tarefaId: r.tarefa.id, estado: r.tarefa.estado }).catch(() => undefined);
  return NextResponse.json({ tarefa: tarefaPublica(r.tarefa) });
}
