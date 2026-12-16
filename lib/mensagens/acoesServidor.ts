/**
 * lib/mensagens/acoesServidor.ts — #978 PR 2: o que as rotas de editar, apagar e reagir têm em comum (SERVER).
 * Acha a conversa e a mensagem (da mesma conversa), confere quem pode, e manda a mensagem nova ao vivo.
 */
import { NextResponse } from "next/server";
import { prisma, sessaoUsuario, exigirFlag, isObjectId, agentesDoCanal, pessoas, paraWire, comRespostas, type Usuario } from "@/lib/canal/server";
import { podeLer, podeEscrever } from "@/lib/canal/gate";
import { EV_MENSAGEM_MUDOU, publicarPusher } from "@/lib/canal/realtime";
import { avisoDaMensagem, semFotoEmbutida } from "@/lib/canal/aviso";
import { mesmaOrigem } from "@/lib/estudo/rota";
import type { MensagemWire } from "@/lib/canal/wire";

type Canal = NonNullable<Awaited<ReturnType<typeof prisma.canal.findUnique>>>;
type Msg = NonNullable<Awaited<ReturnType<typeof prisma.canalMensagem.findUnique>>>;
export type Achado = { u: Usuario; canal: Canal; m: Msg };

export const jsonSemCache = (b: unknown, status = 200) => NextResponse.json(b, { status, headers: { "Cache-Control": "no-store" } });

/** a conversa, a mensagem e quem pede — ou a resposta de erro. `escrever`: precisa poder escrever na conversa */
export async function acharMensagem(req: Request, params: { id: string; mid: string }, escrever: boolean): Promise<Achado | NextResponse> {
  const off = exigirFlag(); if (off) return off;
  if (!mesmaOrigem(req)) return jsonSemCache({ error: "Forbidden" }, 403);
  const u = await sessaoUsuario();
  if (!u) return jsonSemCache({ error: "Unauthorized" }, 401);
  if (!isObjectId(params.id) || !isObjectId(params.mid)) return jsonSemCache({ error: "Not found" }, 404);
  const canal = await prisma.canal.findUnique({ where: { id: params.id } });
  if (!canal || !podeLer(canal, u.id)) return jsonSemCache({ error: "Not found" }, 404);
  if (escrever && !podeEscrever(canal, u.id)) return jsonSemCache({ error: "Forbidden" }, 403);
  const m = await prisma.canalMensagem.findFirst({ where: { id: params.mid, canalId: canal.id } });
  if (!m || (m.apagadaPara ?? []).includes(u.id)) return jsonSemCache({ error: "Not found" }, 404);
  return { u, canal, m };
}

/** a mensagem como a tela recebe (com o trecho da respondida) — e manda ao vivo para quem está com a conversa aberta */
export async function publicarMudanca(canal: Canal, m: Msg): Promise<MensagemWire> {
  const [agentes, gente] = await Promise.all([agentesDoCanal(m.autorTipo === "agente" ? canal.ownerId : m.autorId, canal.agentes), pessoas([m.autorId])]);
  const [wire] = await comRespostas([m], [paraWire(m, gente, agentes)], gente, agentes);
  await publicarPusher(canal.id, EV_MENSAGEM_MUDOU, avisoDaMensagem(wire!));
  return semFotoEmbutida(wire!);
}
