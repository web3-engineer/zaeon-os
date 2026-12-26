/**
 * GET /api/canal/[id]/mensagem/[mid]/leituras — #998 PR 2 (item 13): no grupo, quem já leu a MINHA mensagem e quem ainda
 * não. Só quem escreveu a mensagem vê. O cursor (CanalLeitura.lidoAte) diz até onde cada pessoa leu, não a que horas leu
 * cada mensagem — por isso a resposta não traz hora.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { prisma, sessaoUsuario, isObjectId, pessoas } from "@/lib/canal/server";
import { podeLer } from "@/lib/canal/gate";
import { exigirMensagens } from "@/lib/mensagens/flags";
import { jsonSemCache } from "@/lib/mensagens/acoesServidor";

export async function GET(_req: Request, { params }: { params: { id: string; mid: string } }) {
  const off = exigirMensagens(); if (off) return off;
  const u = await sessaoUsuario();
  if (!u) return jsonSemCache({ error: "Unauthorized" }, 401);
  if (!isObjectId(params.id) || !isObjectId(params.mid)) return jsonSemCache({ error: "Not found" }, 404);
  const canal = await prisma.canal.findUnique({ where: { id: params.id } });
  if (!canal || !podeLer(canal, u.id) || canal.dmCom || canal.dmAgente) return jsonSemCache({ error: "Not found" }, 404);
  const m = await prisma.canalMensagem.findFirst({ where: { id: params.mid, canalId: canal.id } });
  if (!m || m.apagadaEm || m.autorTipo !== "humano" || m.autorId !== u.id) return jsonSemCache({ error: "Not found" }, 404);
  const ids = [...new Set([canal.ownerId, ...(canal.membros ?? [])])].filter((id) => id !== u.id);
  const [linhas, gente] = await Promise.all([
    ids.length ? prisma.canalLeitura.findMany({ where: { canalId: canal.id, userId: { in: ids } } }) : Promise.resolve([]),
    pessoas(ids),
  ]);
  const ate = new Map(linhas.map((l) => [l.userId, l.lidoAte.getTime()]));
  const todos = ids.map((id) => ({ id, nome: gente.get(id)?.nome ?? "Alguém", avatar: gente.get(id)?.avatar ?? null, leu: (ate.get(id) ?? 0) >= m.createdAt.getTime() }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  const semMarca = ({ leu: _leu, ...p }: (typeof todos)[number]) => p;
  return jsonSemCache({ leram: todos.filter((p) => p.leu).map(semMarca), faltam: todos.filter((p) => !p.leu).map(semMarca) });
}
