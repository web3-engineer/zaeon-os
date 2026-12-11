import { NextResponse } from "next/server";
import { lerDadosDoMapa, prismaDb } from "@/lib/estudo/server";
import { camposDoGerador } from "@/lib/estudo/gerador/campos";
import { estudoGeradorOn } from "@/lib/estudo/flag";
import { entrarNoEstudo, naoExiste } from "@/lib/estudo/rota";
import { feitasNoEstudo, lerMapa, type ProgressoDb } from "@/lib/estudo/progressoAlunoServer";
import type { TarefaMapa } from "@/lib/estudo/mapa/tipos";
import { garantirTarefas, tarefaPublica, type TarefasDb } from "@/lib/estudo/tarefas/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** fatia 3: as tarefas do projeto do grupo, só o que o mapa desenha (e o 1º nome de quem pegou cada uma) */
async function tarefasDoMapa(db: TarefasDb, estudo: Parameters<typeof garantirTarefas>[1]): Promise<TarefaMapa[]> {
  try {
    const ts = (await garantirTarefas(db, estudo)).map(tarefaPublica);
    const donos = [...new Set(ts.map((t) => t.donoId).filter((x): x is string => Boolean(x)))];
    const nomes = new Map<string, string>();
    if (donos.length) for (const u of await db.user.findMany({ where: { id: { in: donos } }, select: { id: true, name: true } })) {
      const n = (u.name ?? "").trim().split(/\s+/)[0]; if (n) nomes.set(u.id, n);
    }
    return ts.map((t) => ({
      indice: t.indice, titulo: t.titulo, final: t.final, estado: t.estado, recusada: t.recusada,
      ...(t.parte ? { parte: t.parte } : {}), ...(t.donoId ? { donoId: t.donoId } : {}),
      ...(t.donoId && nomes.get(t.donoId) ? { donoNome: nomes.get(t.donoId) } : {}),
    }));
  } catch (e) {
    console.warn("[estudo-mapa] sem as tarefas:", (e as Error)?.message);
    return []; // o mapa abre sem elas, nunca quebra por causa delas
  }
}

/**
 * GET /api/estudo/[id]/mapa — o que a vista "Mapa vivo" precisa, e só isso: título e árvore, as lições que EU fiz e,
 * de cada arquivo, o nó, o autor e a data (sem conteúdo: um estudo com muitos arquivos grandes não pesa no mapa).
 * Estudo do grupo com o gerador ligado: + as tarefas do projeto (fatia 3).
 */
export async function GET(req: Request, { params }: { params: { id: string } }) {
  const a = await entrarNoEstudo(req, "mapa"); if ("response" in a) return a.response;
  const db = await prismaDb();
  const r = await lerDadosDoMapa(db, params.id, a.userId);
  if (!r) return naoExiste();
  const feitas = feitasNoEstudo(await lerMapa(db as unknown as ProgressoDb, a.userId), params.id, r.estudo.arvore);
  const tarefas = r.estudo.coletivo === true && estudoGeradorOn() ? await tarefasDoMapa(db as unknown as TarefasDb, r.estudo) : undefined;
  return NextResponse.json({
    estudo: { titulo: r.estudo.titulo, arvore: r.estudo.arvore, ...camposDoGerador(r.estudo) },
    arquivos: r.arquivos, eu: a.userId, feitas, ...(tarefas ? { tarefas } : {}),
  });
}
