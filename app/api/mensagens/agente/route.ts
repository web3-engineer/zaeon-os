/**
 * POST /api/mensagens/agente { agentKey } → { canalId } — abre a conversa 1:1 com um agente nas Mensagens, criando
 * na primeira vez (Canal privado com dmAgente; lib/mensagens/dmAgente). O agente tem que ser um que a pessoa pode
 * chamar (os mesmos do Escritório: lib/canal/server agentesDoCanal). Corrida entre abas pode criar duas: a lista
 * mostra a mais antiga (lib/mensagens/lista); aqui, depois de criar, se outra mais antiga já existe, a nova sai.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { prisma, sessaoUsuario, agentesDoCanal } from "@/lib/canal/server";
import { exigirMensagens } from "@/lib/mensagens/flags";
import { abrirDmAgente, type DbDm } from "@/lib/mensagens/abrirDmAgente";

export async function POST(req: Request) {
  const off = exigirMensagens(); if (off) return off;
  const u = await sessaoUsuario();
  if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const agentKey = typeof body?.agentKey === "string" ? body.agentKey : "";
  const agente = agentKey ? (await agentesDoCanal(u.id)).find((a) => a.agentKey === agentKey) : undefined;
  if (!agente) return NextResponse.json({ error: "Agente indisponível." }, { status: 400 });

  const { canalId, criado } = await abrirDmAgente(prisma as unknown as DbDm, u.id, agentKey, agente.nome);
  return NextResponse.json({ canalId }, { status: criado ? 201 : 200 });
}
