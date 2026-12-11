import { NextResponse } from "next/server";
import { ErroArvore } from "@/lib/estudo/arvore";
import { criarEstudo, listarEstudos, prismaDb } from "@/lib/estudo/server";
import { entrarNoEstudo, falhaEstudo, invalido } from "@/lib/estudo/rota";
import { virarEstudo, type VirarDb } from "@/lib/estudo/virar";
import { resumoDoEstudo } from "@/lib/estudo/progressoAluno";
import { lerMapa, type ProgressoDb } from "@/lib/estudo/progressoAlunoServer";
import { iniciarConselho } from "@/lib/conselho/orquestrador";

/** o Conselho da Sala (flag ESTUDO_CONSELHO): só enfileira, nunca atrasa nem derruba a resposta */
const conselho = (id: string) => void iniciarConselho(id).catch((e) => console.warn("[conselho] não iniciou:", id, (e as Error)?.message));

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const a = await entrarNoEstudo(req, "lista"); if ("response" in a) return a.response;
  const db = await prismaDb();
  const [lista, mapa] = await Promise.all([listarEstudos(db, a.userId), lerMapa(db as unknown as ProgressoDb, a.userId)]);
  // #926: cada estudo com o progresso da pessoa ("2 de 4" e quando mexeu, para o "Continuar de onde parou");
  // os ids e os nomes das lições ficam aqui (#930: sai só o nome da lição de agora, no `passoNome`)
  const estudos = lista.map(({ licaoIds, licaoTitulos, ...e }) => ({ ...e, progresso: resumoDoEstudo(licaoIds, mapa[e.id], licaoTitulos) }));
  return NextResponse.json({ estudos });
}

export async function POST(req: Request) {
  const a = await entrarNoEstudo(req, "criar"); if ("response" in a) return a.response;
  const body = await req.json().catch(() => ({}));
  // "Virar estudo": a conversa (scopeId) vira o estudo — título dela, árvore proposta, artefatos já gravados
  if (body?.deConversa !== undefined) {
    const scopeId = typeof body.deConversa === "string" ? body.deConversa.trim() : "";
    if (!scopeId || scopeId.length > 200) return invalido();
    const r = await virarEstudo((await prismaDb()) as VirarDb, { userId: a.userId, scopeId });
    if (!r.ok) return falhaEstudo(r.motivo, r.motivo === "conflito" ? { estudoId: r.estudoId } : undefined);
    conselho(r.id);
    return NextResponse.json({ ok: true, id: r.id, rev: r.rev });
  }
  const titulo = typeof body?.titulo === "string" ? body.titulo : "";
  try {
    const e = await criarEstudo(await prismaDb(), { ownerId: a.userId, titulo, arvore: body?.arvore ?? [] });
    conselho(e.id);
    return NextResponse.json({ ok: true, id: e.id, rev: e.rev });
  } catch (err) {
    if (err instanceof ErroArvore) return invalido();
    throw err;
  }
}
