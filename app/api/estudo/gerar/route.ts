import { NextResponse } from "next/server";
import { isSuperAdmin } from "@/lib/auth/roles";
import { prismaDb } from "@/lib/estudo/server";
import { entrarNoGerador, invalido, mesmaOrigem, semPermissao } from "@/lib/estudo/rota";
import { criarEstudoGerado, liberarGeracao, limiteDiario, reservarGeracao, type GeracaoDb } from "@/lib/estudo/gerador/criar";
import { detectarDominio } from "@/lib/estudo/gerador/dominio";
import { gerarEsqueleto } from "@/lib/estudo/gerador/esqueleto";
import { ErroGerador } from "@/lib/estudo/gerador/modelo";
import { ehDominio } from "@/lib/estudo/gerador/tipos";
import { enfileirarGeracao } from "@/lib/queue/estudoGerar";
import { iniciarConselho } from "@/lib/conselho/orquestrador";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

type UserDb = { user: { findUnique(a: { where: { id: string }; select: { email: true; role: true } }): Promise<{ email: string | null; role: string | null } | null> } };

/**
 * POST /api/estudo/gerar { tema, dominio? } — o grupo digita um tema e recebe o estudo inteiro traçado: o esqueleto
 * (4 fases, partes, tarefas) na hora; o conteúdo das lições vai pra fila `estudo-gerar`.
 * Limite: ESTUDO_GERADOR_POR_DIA por pessoa em 24 h (reservado antes do modelo; devolvido se ele falhar).
 */
export async function POST(req: Request) {
  const a = await entrarNoGerador(req, "gerar", "ai-heavy"); if ("response" in a) return a.response;
  if (!mesmaOrigem(req)) return semPermissao();
  const body = await req.json().catch(() => ({}));
  const tema = typeof body?.tema === "string" ? body.tema.trim() : "";
  if (tema.length < 3 || tema.length > 200) return invalido();
  const db = await prismaDb();
  const u = await (db as unknown as UserDb).user.findUnique({ where: { id: a.userId }, select: { email: true, role: true } }).catch(() => null);
  const gdb = db as unknown as GeracaoDb;
  const usoId = await reservarGeracao(gdb, a.userId, isSuperAdmin({ email: u?.email, role: u?.role }));
  if (!usoId) {
    const n = limiteDiario();
    return NextResponse.json({ error: `Você já gerou ${n} ${n === 1 ? "estudo" : "estudos"} hoje.` }, { status: 429 });
  }
  try {
    const dominio = ehDominio(body?.dominio) ? body.dominio : await detectarDominio(tema);
    const esqueleto = await gerarEsqueleto(tema, dominio, { userId: a.userId });
    const { id, ordem } = await criarEstudoGerado(gdb, { userId: a.userId, tema, dominio, esqueleto, usoId });
    await enfileirarGeracao(id, ordem).catch((e) => console.warn("[estudo-gerar] não enfileirou:", id, (e as Error)?.message));
    void iniciarConselho(id).catch((e) => console.warn("[conselho] não iniciou:", id, (e as Error)?.message)); // flag ESTUDO_CONSELHO; só enfileira
    return NextResponse.json({ ok: true, id, dominio, titulo: esqueleto.titulo });
  } catch (e) {
    await liberarGeracao(gdb, usoId);
    if (e instanceof ErroGerador) return NextResponse.json({ error: "Não deu para gerar o estudo agora. Tente de novo." }, { status: 503 });
    throw e;
  }
}
