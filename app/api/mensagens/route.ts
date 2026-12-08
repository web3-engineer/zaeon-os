/**
 * /api/mensagens — a lista das Mensagens (lib/mensagens/lista): "Seus agentes" + "Conversas" (privadas e grupos),
 * cada uma com a última mensagem e as não lidas (lib/mensagens/leitura).
 *   GET            → { agentes: ItemLista[], conversas: ItemLista[] }
 *   GET ?resumo=2  → { naoLidas } (o selo da sidebar — e é por esta resposta que o cliente sabe se a flag está ligada)
 * Flag MENSAGENS (404 desligada). #936: o ?resumo=2 desligado responde 200 { ligado: false } — o 404 aparecia como erro
 * vermelho no console de toda tela do Laboratório. O ?resumo=1 (aba aberta com o bundle de antes do deploy) continua 404:
 * aquele cliente lê qualquer 200 como "ligada". O resto da rota continua 404. Até 50 canais; por canal, última + contagem em paralelo (índice [canalId, createdAt]);
 * o resumo só conta (não busca a última). Conversa de agente duplicada (corrida entre abas) não entra (semDuplicadas).
 * PRIMEIRA VEZ (a pessoa não tem cursor nenhum): os cursores nascem "agora" — o histórico do Escritório não vira 99+.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { prisma, sessaoUsuario, agentesDoCanal, pessoas } from "@/lib/canal/server";
import { podeLer } from "@/lib/canal/gate";
import { exigirMensagens } from "@/lib/mensagens/flags";
import { filtroNaoLidas } from "@/lib/mensagens/leitura";
import { montarLista, semDuplicadas, type UltimaLinha } from "@/lib/mensagens/lista";

export const MAX_CONVERSAS = 50;
const json = (b: unknown, status = 200) => NextResponse.json(b, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(req: Request) {
  const off = exigirMensagens();
  if (off) return new URL(req.url).searchParams.get("resumo") === "2" ? json({ ligado: false }) : off;
  const u = await sessaoUsuario();
  if (!u) return json({ error: "Unauthorized" }, 401);

  const canais = semDuplicadas((await prisma.canal.findMany({
    where: { OR: [{ ownerId: u.id }, { membros: { has: u.id } }, { dmCom: u.id }] },
    orderBy: { updatedAt: "desc" },
    take: MAX_CONVERSAS,
  })).filter((c) => podeLer(c, u.id)));
  const ids = canais.map((c) => c.id);
  const primeiraVez = ids.length > 0 && (await prisma.canalLeitura.count({ where: { userId: u.id } })) === 0;
  if (primeiraVez) {
    const agora = new Date();
    await prisma.canalLeitura.createMany({ data: ids.map((canalId) => ({ canalId, userId: u.id, lidoAte: agora })) }).catch(() => undefined);
  }
  const leituras = ids.length ? await prisma.canalLeitura.findMany({ where: { userId: u.id, canalId: { in: ids } } }) : [];
  const lidoAte = new Map(leituras.map((l) => [l.canalId, l.lidoAte]));
  const contar = (canalId: string) => prisma.canalMensagem.count({ where: filtroNaoLidas(canalId, u.id, lidoAte.get(canalId) ?? null) });

  if (new URL(req.url).searchParams.get("resumo")) {
    const n = await Promise.all(ids.map(contar));
    return json({ naoLidas: n.reduce((s, x) => s + x, 0) });
  }

  const porCanal = await Promise.all(canais.map(async (c) => {
    const [ultima, naoLidas] = await Promise.all([
      prisma.canalMensagem.findFirst({ where: { canalId: c.id }, orderBy: { createdAt: "desc" }, select: { autorTipo: true, autorId: true, texto: true, createdAt: true } }),
      contar(c.id),
    ]);
    return { id: c.id, ultima, naoLidas };
  }));

  const ultimas = new Map<string, UltimaLinha>();
  for (const p of porCanal) if (p.ultima) ultimas.set(p.id, p.ultima);
  const outros = canais.flatMap((c) => (c.dmCom ? [c.ownerId === u.id ? c.dmCom : c.ownerId] : []));
  const autores = [...ultimas.values()].filter((m) => m.autorTipo !== "agente").map((m) => m.autorId);
  const [agentes, gente] = await Promise.all([agentesDoCanal(u.id), pessoas([...outros, ...autores])]);

  return json(montarLista({
    eu: u.id,
    canais: canais.map((c) => ({ id: c.id, ownerId: c.ownerId, titulo: c.titulo, dmCom: c.dmCom ?? null, dmAgente: c.dmAgente ?? null, createdAt: c.createdAt, updatedAt: c.updatedAt })),
    ultimas,
    naoLidas: new Map(porCanal.map((p) => [p.id, p.naoLidas])),
    agentes,
    pessoas: gente,
  }));
}
