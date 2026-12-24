/**
 * POST /api/canal/[id]/enquete { pergunta, opcoes } — #991 PR 2 (item 9): criar uma enquete no GRUPO.
 * Pergunta + 2 a 10 opções (lib/mensagens/extras). Vira uma mensagem "📊 pergunta" com a enquete junto; nenhum agente
 * responde (a enquete é para as pessoas). Conversa a dois e conversa com agente não têm enquete.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { prisma, sessaoUsuario, exigirFlag, isObjectId } from "@/lib/canal/server";
import { podeEscrever } from "@/lib/canal/gate";
import { EV_MENSAGEM, publicarPusher, type MensagemWire } from "@/lib/canal/realtime";
import { avisarQueChegou } from "@/lib/mensagens/aoVivo.server";
import { jsonSemCache } from "@/lib/mensagens/acoesServidor";
import { enqueteParaWire, montarEnquete, textoDaEnquete } from "@/lib/mensagens/extras";
import { mesmaOrigem } from "@/lib/estudo/rota";

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const off = exigirFlag(); if (off) return off;
  if (!mesmaOrigem(req)) return jsonSemCache({ error: "Forbidden" }, 403);
  const u = await sessaoUsuario();
  if (!u) return jsonSemCache({ error: "Unauthorized" }, 401);
  if (!isObjectId(params.id)) return jsonSemCache({ error: "Not found" }, 404);
  const canal = await prisma.canal.findUnique({ where: { id: params.id } });
  if (!canal) return jsonSemCache({ error: "Not found" }, 404);
  if (!podeEscrever(canal, u.id)) return jsonSemCache({ error: "Forbidden" }, 403);
  if (canal.dmCom || canal.dmAgente) return jsonSemCache({ error: "Enquete é só em grupo." }, 400);
  const body = await req.json().catch(() => ({}));
  const e = montarEnquete(body?.pergunta, body?.opcoes);
  if ("erro" in e) return jsonSemCache({ error: e.erro }, 400);
  const texto = textoDaEnquete(e.pergunta);
  const row = await prisma.canalMensagem.create({ data: { canalId: canal.id, autorTipo: "humano", autorId: u.id, texto, mencoes: [], enquete: e } });
  await prisma.canal.updateMany({ where: { id: canal.id }, data: { updatedAt: new Date() } }).catch(() => undefined);
  const wire: MensagemWire = {
    id: row.id, canalId: canal.id, autorTipo: "humano", autorId: u.id, texto, mencoes: [],
    createdAt: row.createdAt.toISOString(), autorNome: u.name || "Alguém", autorAvatar: u.image ?? null,
    enquete: enqueteParaWire(e),
  };
  await publicarPusher(canal.id, EV_MENSAGEM, wire);
  await avisarQueChegou(canal, u.id);
  return jsonSemCache({ ok: true, mensagem: wire }, 201);
}
