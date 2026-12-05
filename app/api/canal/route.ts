/**
 * /api/canal — GET: meus canais (dono ou membro). POST { titulo, acesso?, agentes? }: cria.
 * Flag NEXT_PUBLIC_ESCRITORIO_COWORK (404 desligada). Sessão obrigatória.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { prisma, sessaoUsuario, exigirFlag } from "@/lib/canal/server";
import { normalizarAcesso, podeLer } from "@/lib/canal/gate";
import { isAgentKey } from "@/lib/agents/roster";

/** Mensagens (P1): as conversas 1:1 com agente (dmAgente) não são escritórios. No Mongo, `null` não pega o campo
 *  AUSENTE dos canais antigos — por isso os dois casos. Vai NA consulta (antes do `take`). */
const SEM_DM_AGENTE = { OR: [{ dmAgente: null }, { dmAgente: { isSet: false } }] };
// estudo coletivo: o canal da turma de uma sala mora na sala (lib/coletivo), não no Escritório
const SEM_SALA = { OR: [{ salaColetivaId: null }, { salaColetivaId: { isSet: false } }] };

export async function GET() {
  const off = exigirFlag(); if (off) return off;
  const u = await sessaoUsuario();
  if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const canais = await prisma.canal.findMany({
    // dono, membro, ou o outro lado de uma conversa privada (#396: dmCom)
    where: { AND: [{ OR: [{ ownerId: u.id }, { membros: { has: u.id } }, { dmCom: u.id }] }, SEM_DM_AGENTE] },
    orderBy: { updatedAt: "desc" },
    take: 50,
  });
  // só o que a pessoa LÊ (a mesma regra das outras rotas): a lista nunca oferece um canal que vai dar 403
  // Mensagens (P1): as conversas 1:1 com agente (dmAgente) moram nas Mensagens, não no Escritório. Filtro em JS:
  // no Mongo, `dmAgente: null` não pega o campo ausente dos canais antigos.
  return NextResponse.json({ canais: canais.filter((c) => !c.dmAgente && !c.salaColetivaId && podeLer(c, u.id)).map((c) => ({ ...c, souDono: c.ownerId === u.id })) });
}

export async function POST(req: Request) {
  const off = exigirFlag(); if (off) return off;
  const u = await sessaoUsuario();
  if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const titulo = String(body?.titulo ?? "").trim().slice(0, 80);
  if (!titulo) return NextResponse.json({ error: "Dê um nome ao canal." }, { status: 400 });
  // `primeiro: true` = auto-criação do cliente quando a lista veio vazia. Idempotente: se um
  // canal meu já existe (efeito duplo do React/StrictMode, duas abas), devolve ele (200).
  if (body?.primeiro === true) {
    // uma conversa de agente das Mensagens não é "o primeiro escritório"
    const meu = await prisma.canal.findFirst({ where: { AND: [{ ownerId: u.id }, SEM_DM_AGENTE, SEM_SALA] }, orderBy: { createdAt: "asc" } });
    if (meu) return NextResponse.json({ canal: { ...meu, souDono: true } });
  }
  const agentes: string[] = Array.isArray(body?.agentes) ? ([...new Set(body.agentes.filter(isAgentKey))] as string[]).slice(0, 12) : ["aura"];
  const canal = await prisma.canal.create({
    data: { ownerId: u.id, titulo, acesso: normalizarAcesso(body?.acesso), membros: [], agentes },
  });
  return NextResponse.json({ canal: { ...canal, souDono: true } }, { status: 201 });
}
